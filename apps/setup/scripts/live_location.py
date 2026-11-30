#!/usr/bin/env python3
"""
Keep one DVT location-simulation session open and move the iPhone for every
"lat lng" line read on stdin. Walking used to respawn `simulate-location set`
(and its tunnel) for each step, which made the position jump every ~2 s.

pymobiledevice3's own `simulate-location set/play` block their asyncio loop in
wait_return() once done, which starves the userspace tunnel: the iPhone goes
back to its real position after a few seconds. Here the loop keeps running and
the session holds until stdin closes.

The iPhone is reached over USB when it is plugged in, otherwise over Wi-Fi
(same network) through the RemotePairing record `lockdown remotepairing --pair`
wrote while it was plugged in. Both use the no-root userspace tunnel.

Prints "ready" once connected, "applied" after each location is set and
"cleared" after a "clear" line. Prints "locked" while it waits for the iPhone
to be unlocked to mount Apple's Developer Disk Image.

Usage: python3 live_location.py stream [--udid UDID]
       python3 live_location.py play [--udid UDID] ROUTE.gpx
       python3 live_location.py clear [--udid UDID]
"""

import asyncio
import plistlib
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Optional

import typer

from packaging.version import Version
from pymobiledevice3 import usbmux
from pymobiledevice3.exceptions import (
    AlreadyMountedError,
    ConnectionTerminatedError,
    DeveloperModeIsNotEnabledError,
    NoSuchBuildIdentityError,
    PasswordRequiredError,
)
from pymobiledevice3.pair_records import iter_remote_paired_identifiers
from pymobiledevice3.remote import tunnel_service, userspace_tunnel
from pymobiledevice3.common import get_home_folder
from pymobiledevice3.services.cryptexd import CryptexdService, fetch_cryptex_ddi, load_cryptex1_assets
from pymobiledevice3.services.dvt.instruments.dvt_provider import DvtProvider
from pymobiledevice3.services.dvt.instruments.location_simulation import LocationSimulation
from pymobiledevice3.services.mobile_image_mounter import (
    DeveloperDiskImageMounter,
    PersonalizedImageMounter,
    auto_mount,
    fetch_personalized_ddi,
)

cli = typer.Typer(name="live-location", no_args_is_help=True)

UdidOption = Annotated[Optional[str], typer.Option("--udid", help="Target device UDID")]

# Matched by humanizePmd3Error in src/usb.js.
NO_DEVICE_MESSAGE = (
    "AnylocNoDevice: iPhone not found over USB nor on this Wi-Fi network."
)
NOT_PAIRED_MESSAGE = (
    "AnylocWifiNotPaired: no USB iPhone and no Wi-Fi pairing on this computer."
)
DDI_FAILED_MESSAGE = "AnylocDdiFailed: could not mount the Developer Disk Image."
LOCKED_MESSAGE = "AnylocDeviceLocked: the iPhone stayed locked while its Developer Disk Image was mounted."

# The iPhone refuses the image while its screen is locked ("DeviceLocked").
# Every customer who hit it unlocked it a few seconds later: wait for that
# instead of failing, and tell the app (stdout "locked") so it can ask for it.
LOCKED_WAIT_SECONDS = 60
LOCKED_RETRY_SECONDS = 3


async def _wifi_tunnel_provider(serial, autopair, remotepairing_fallback=True):
    # Same contract as userspace_tunnel._create_no_root_tunnel_provider, but
    # skips usbmux and goes straight to RemotePairing over bonjour (Wi-Fi).
    services = await tunnel_service.get_remote_pairing_tunnel_services(udid=serial)
    if not services:
        raise ConnectionError(NO_DEVICE_MESSAGE)
    return services[0], None


async def _usb_serial(udid: Optional[str]) -> Optional[str]:
    try:
        device = await usbmux.select_device(udid, connection_type="USB")
    except Exception:
        # No usbmuxd (e.g. Windows without Apple Devices): Wi-Fi only.
        return None
    return device.serial if device else None


@asynccontextmanager
async def location_simulation(udid: Optional[str]):
    serial = await _usb_serial(udid)
    if serial is None:
        if not any(True for _ in iter_remote_paired_identifiers()):
            raise ConnectionError(NOT_PAIRED_MESSAGE)
        # pymobiledevice3 10.10.3 has no public hook to pick the RemotePairing
        # provider; the version is pinned in src/python-setup.js.
        userspace_tunnel._create_no_root_tunnel_provider = _wifi_tunnel_provider
        # None lets any paired iPhone found on the network answer.
        serial = udid

    # The location service only exists once Apple's Developer Disk Image is
    # mounted. Xcode does it on a developer's iPhone; a customer's iPhone never
    # had it, and a reboot unmounts it. The device lists its services when the
    # tunnel opens, so after a fresh mount the tunnel is opened again.
    # A mount the iPhone cut halfway (the tunnel dropped) is tried once more on
    # a fresh tunnel: the image is cached by then, so the retry is quick.
    for attempt in range(2):
        try:
            async with userspace_tunnel.UserspaceRsdTunnel(serial=serial) as rsd:
                mounted_now = await ensure_developer_image(rsd)
                if not mounted_now:
                    async with DvtProvider(rsd) as dvt, LocationSimulation(dvt) as simulation:
                        yield simulation
                    return
            break
        except DdiConnectionLost:
            if attempt:
                raise

    async with (
        userspace_tunnel.UserspaceRsdTunnel(serial=serial) as rsd,
        DvtProvider(rsd) as dvt,
        LocationSimulation(dvt) as simulation,
    ):
        yield simulation


class DdiConnectionLost(RuntimeError):
    """The iPhone dropped the tunnel while the image was being mounted."""


# What pymobiledevice3 10.10.3 raises when the tunnel's lockdown connection
# drops mid-mount: it tries to reconnect, which RemoteXPC can't do
# (NotImplementedError: "RemoteXPC service connections should only be
# created using RemoteServiceDiscoveryService").
CONNECTION_LOST_ERRORS = (NotImplementedError, ConnectionError, ConnectionTerminatedError)


async def ensure_developer_image(provider) -> bool:
    """Mount the Developer Disk Image if needed; True when it was mounted now."""
    personalized = Version(provider.product_version) >= Version("17.0")
    # The iPhone serves one image-mounter client at a time: this one must be
    # closed before auto_mount opens its own, or that one waits forever and the
    # iPhone stays at its real position after every reboot.
    async with (PersonalizedImageMounter if personalized else DeveloperDiskImageMounter)(
        provider
    ) as mounter:
        if await mounter.is_image_mounted(mounter.IMAGE_TYPE):
            return False
        identifiers = await personalization_identifiers(mounter) if personalized else {}
    device = describe_device(provider, identifiers)

    loop = asyncio.get_running_loop()
    deadline = loop.time() + LOCKED_WAIT_SECONDS
    told_locked = False
    while True:
        try:
            if personalized:
                await mount_personalized(provider, identifiers)
            else:
                await auto_mount(provider)
            return True
        except AlreadyMountedError:
            return False
        except DeveloperModeIsNotEnabledError:
            raise
        except CONNECTION_LOST_ERRORS as error:
            raise DdiConnectionLost(f"{DDI_FAILED_MESSAGE} ({type(error).__name__}: {error}) [{device}]") from error
        except Exception as error:
            if not is_device_locked(error):
                raise RuntimeError(f"{DDI_FAILED_MESSAGE} ({type(error).__name__}: {error}) [{device}]") from error
            if loop.time() >= deadline:
                raise RuntimeError(f"{LOCKED_MESSAGE} [{device}]") from error
            if not told_locked:
                print("locked", flush=True)
                told_locked = True
            await asyncio.sleep(LOCKED_RETRY_SECONDS)


async def mount_personalized(provider, identifiers: dict) -> None:
    """
    iOS 17+: mount Apple's personalized image, or install it as a cryptex when
    the image's manifest has nothing for this iPhone's chip.

    The personalized manifest lists one entry per board and chip. The newest
    iPhones are missing from it (27A5228h, and upstream's 27B52, stop at chip
    0x8150): pymobiledevice3 then walked onto the last, chip-less entry and
    failed with KeyError: 'ApBoardID'. The cryptex image, the way Xcode
    installs it, is signed for any chip, so that iPhone gets it instead.
    """
    # The first time, the image (~20 MB) is downloaded with a blocking
    # requests.get. Run on the event loop, it froze the userspace tunnel for
    # the whole download and the iPhone dropped the connection, so the first
    # mount always failed. In a thread the tunnel keeps going. Cached in
    # ~/.pymobiledevice3 afterwards.
    _image, build_manifest, _trustcache = await asyncio.to_thread(fetch_personalized_ddi)
    if manifest_covers(plistlib.loads(build_manifest.read_bytes()), identifiers):
        try:
            # Apple then signs the image for this iPhone: needs internet.
            await auto_mount(provider)
            return
        except (KeyError, NoSuchBuildIdentityError):
            pass
    await install_cryptex_image(provider)


async def install_cryptex_image(provider) -> None:
    restore_dir = await asyncio.to_thread(cryptex_restore_dir)
    await CryptexdService(provider).auto_install_ddi(restore_dir)


def cryptex_restore_dir() -> Path:
    """
    The cryptex image (~17 MB), downloaded once. pymobiledevice3 10.10.3
    downloads it again whenever its build differs from the one it expects
    (27A5228h), and Apple's repository now serves 27B52: reuse the copy on disk.
    """
    cached = get_home_folder() / "Xcode_iOS_DDI_Cryptex"
    if (cached / "BuildManifest.plist").exists():
        try:
            load_cryptex1_assets(cached)
            return cached
        except Exception:
            pass  # Partial or broken copy: download it again.
    return fetch_cryptex_ddi()


async def personalization_identifiers(mounter) -> dict:
    """Board and chip of the iPhone; empty when it won't say (the mount still runs)."""
    try:
        return await mounter.query_personalization_identifiers()
    except CONNECTION_LOST_ERRORS:
        raise
    except Exception:
        return {}


def manifest_covers(build_manifest: dict, identifiers: dict) -> bool:
    """True when the manifest has an entry for this iPhone's board and chip."""
    board, chip = identifiers.get("BoardId"), identifiers.get("ChipID")
    if board is None or chip is None:
        return True  # Unknown: let pymobiledevice3 decide, the cryptex catches a miss.
    for identity in build_manifest.get("BuildIdentities", []):
        try:
            if int(identity["ApBoardID"], 0) == board and int(identity["ApChipID"], 0) == chip:
                return True
        except (KeyError, TypeError, ValueError):
            continue  # The cryptex entry has no ApBoardID.
    return False


def is_device_locked(error: BaseException) -> bool:
    return isinstance(error, PasswordRequiredError) or "DeviceLocked" in str(error)


def describe_device(provider, identifiers: dict) -> str:
    """Model, iOS and chip, for the error report: no serial, no UDID."""
    parts = [
        str(getattr(provider, "product_type", None) or "unknown model"),
        f"iOS {getattr(provider, 'product_version', None) or '?'}",
    ]
    for key, label in (("ChipID", "chip"), ("BoardId", "board")):
        value = identifiers.get(key)
        if isinstance(value, int):
            parts.append(f"{label} {value:#x}")
    return ", ".join(parts)


async def wait_stdin_closed(loop: asyncio.AbstractEventLoop) -> None:
    while await loop.run_in_executor(None, sys.stdin.readline):
        pass


async def _stream(udid: Optional[str]) -> None:
    loop = asyncio.get_running_loop()
    async with location_simulation(udid) as simulation:
        print("ready", flush=True)
        while True:
            line = await loop.run_in_executor(None, sys.stdin.readline)
            if not line:
                break
            parts = line.split()
            if parts == ["clear"]:
                await simulation.clear()
                print("cleared", flush=True)
                continue
            if len(parts) != 2:
                continue
            try:
                lat, lng = float(parts[0]), float(parts[1])
            except ValueError:
                continue
            await simulation.set(lat, lng)
            print("applied", flush=True)


async def _play(udid: Optional[str], filename: Path) -> None:
    loop = asyncio.get_running_loop()
    async with location_simulation(udid) as simulation:
        print("ready", flush=True)
        await simulation.play_gpx_file(str(filename))
        print("done", flush=True)
        await wait_stdin_closed(loop)


async def _clear(udid: Optional[str]) -> None:
    async with location_simulation(udid) as simulation:
        await simulation.clear()
        print("cleared", flush=True)


@cli.command("stream")
def stream(udid: UdidOption = None) -> None:
    """Apply each "lat lng" (or "clear") stdin line; exit when stdin closes."""
    asyncio.run(_stream(udid))


@cli.command("play")
def play(
    filename: Annotated[Path, typer.Argument(exists=True, file_okay=True, dir_okay=False)],
    udid: UdidOption = None,
) -> None:
    """Replay a GPX route, then hold its last point until stdin closes."""
    asyncio.run(_play(udid, filename))


@cli.command("clear")
def clear(udid: UdidOption = None) -> None:
    """Stop simulating the location."""
    asyncio.run(_clear(udid))


if __name__ == "__main__":
    cli()
