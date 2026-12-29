"""
Tests of the Developer Disk Image mount in scripts/live_location.py, with fake
iPhone services. Run with the app's bundled Python (it has pymobiledevice3):

    python-dist/arm64/python/bin/python3 -m unittest discover -s tests
"""

import contextlib
import importlib.util
import io
import plistlib
import sys
import tempfile
import unittest
from pathlib import Path

from pymobiledevice3.exceptions import AlreadyMountedError, CryptexdError, PyMobileDevice3Exception

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "live_location.py"
spec = importlib.util.spec_from_file_location("live_location", SCRIPT)
live_location = importlib.util.module_from_spec(spec)
spec.loader.exec_module(live_location)

COVERED = {"BoardId": 0x4, "ChipID": 0x8150}
# Newest iPhone generation: not in the 27A5228h (nor 27B52) manifest.
NEWEST = {"BoardId": 0x4, "ChipID": 0x8160}


def manifest(*chips):
    identities = [{"ApBoardID": "0x04", "ApChipID": hex(chip)} for chip in chips]
    # Like Apple's: the cryptex entry, last, has no ApBoardID.
    identities.append({"Info": {"Variant": "Developer Disk Image Cryptex"}, "Cryptex1,ChipID": "0xFE01"})
    return {"ProductBuildVersion": "27A5228h", "BuildIdentities": identities}


class FakeProvider:
    product_version = "27.0"
    product_type = "iPhone18,1"
    udid = "00008160-SECRET"


def fake_mounter(identifiers, mounted=False):
    class Mounter:
        IMAGE_TYPE = "Personalized"

        def __init__(self, provider):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def is_image_mounted(self, image_type):
            return mounted

        async def query_personalization_identifiers(self):
            if isinstance(identifiers, Exception):
                raise identifiers
            return identifiers

    return Mounter


class EnsureDeveloperImage(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.calls = []
        self.saved = {
            name: getattr(live_location, name)
            for name in (
                "PersonalizedImageMounter",
                "fetch_personalized_ddi",
                "fetch_cryptex_ddi",
                "cryptex_restore_dir",
                "auto_mount",
                "CryptexdService",
                "LOCKED_WAIT_SECONDS",
                "LOCKED_RETRY_SECONDS",
            )
        }
        self.tmp = tempfile.TemporaryDirectory()
        self.manifest_path = Path(self.tmp.name) / "BuildManifest.plist"
        self.set_manifest(manifest(0x8140, 0x8150))
        live_location.fetch_personalized_ddi = lambda: (None, self.manifest_path, None)
        live_location.cryptex_restore_dir = lambda: self.calls.append("fetch_cryptex") or Path(self.tmp.name)
        self.auto_mount_errors = []
        self.cryptex_errors = []

        async def auto_mount(provider):
            self.calls.append("auto_mount")
            if self.auto_mount_errors:
                raise self.auto_mount_errors.pop(0)

        test = self

        class Cryptexd:
            def __init__(self, provider):
                pass

            async def auto_install_ddi(self, restore_dir=None):
                assert restore_dir == Path(test.tmp.name)
                test.calls.append("cryptex")
                if test.cryptex_errors:
                    raise test.cryptex_errors.pop(0)

        live_location.auto_mount = auto_mount
        live_location.CryptexdService = Cryptexd
        live_location.LOCKED_RETRY_SECONDS = 0
        live_location.PersonalizedImageMounter = fake_mounter(COVERED)

    def tearDown(self):
        for name, value in self.saved.items():
            setattr(live_location, name, value)
        self.tmp.cleanup()

    def set_manifest(self, content):
        self.manifest_path.write_bytes(plistlib.dumps(content))

    async def ensure(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            try:
                return await live_location.ensure_developer_image(FakeProvider()), out.getvalue()
            finally:
                self.stdout = out.getvalue()

    async def test_already_mounted_does_nothing(self):
        live_location.PersonalizedImageMounter = fake_mounter(COVERED, mounted=True)
        self.assertEqual(await self.ensure(), (False, ""))
        self.assertEqual(self.calls, [])

    async def test_covered_iphone_uses_the_personalized_image(self):
        self.assertEqual((await self.ensure())[0], True)
        self.assertEqual(self.calls, ["auto_mount"])

    async def test_newest_iphone_gets_the_cryptex_image(self):
        # The 28/11 failure: KeyError: 'ApBoardID' on an iPhone the manifest lacks.
        live_location.PersonalizedImageMounter = fake_mounter(NEWEST)
        self.assertEqual((await self.ensure())[0], True)
        self.assertEqual(self.calls, ["fetch_cryptex", "cryptex"])

    async def test_keyerror_from_pymobiledevice3_falls_back_to_the_cryptex(self):
        live_location.PersonalizedImageMounter = fake_mounter({})  # identifiers unknown
        self.auto_mount_errors = [KeyError("ApBoardID")]
        self.assertEqual((await self.ensure())[0], True)
        self.assertEqual(self.calls, ["auto_mount", "fetch_cryptex", "cryptex"])

    async def test_identifiers_query_failing_still_mounts(self):
        live_location.PersonalizedImageMounter = fake_mounter(PyMobileDevice3Exception("no"))
        self.assertEqual((await self.ensure())[0], True)
        self.assertEqual(self.calls, ["auto_mount"])

    async def test_cryptex_already_installed_is_not_an_error(self):
        live_location.PersonalizedImageMounter = fake_mounter(NEWEST)
        self.cryptex_errors = [AlreadyMountedError()]
        self.assertEqual((await self.ensure())[0], False)

    async def test_cryptex_refused_is_reported_with_the_model(self):
        live_location.PersonalizedImageMounter = fake_mounter(NEWEST)
        self.cryptex_errors = [CryptexdError("install failed: invalid asset")]
        with self.assertRaises(RuntimeError) as caught:
            await self.ensure()
        message = str(caught.exception)
        self.assertIn("AnylocDdiFailed", message)
        self.assertIn("CryptexdError", message)
        self.assertIn("iPhone18,1, iOS 27.0, chip 0x8160, board 0x4", message)
        self.assertNotIn("SECRET", message)

    async def test_locked_iphone_waits_for_the_unlock(self):
        # The 27/11 and 28/11 failures: the customer unlocked a few seconds later.
        locked = PyMobileDevice3Exception("command ReceiveBytes failed with: {'Error': 'DeviceLocked'}")
        self.auto_mount_errors = [locked, locked]
        result, stdout = await self.ensure()
        self.assertTrue(result)
        self.assertEqual(self.calls, ["auto_mount"] * 3)
        self.assertEqual(stdout, "locked\n")

    async def test_locked_too_long_gives_the_locked_marker(self):
        live_location.LOCKED_WAIT_SECONDS = 0
        locked = PyMobileDevice3Exception("command ReceiveBytes failed with: {'Error': 'DeviceLocked'}")
        self.auto_mount_errors = [locked]
        with self.assertRaises(RuntimeError) as caught:
            await self.ensure()
        self.assertIn("AnylocDeviceLocked", str(caught.exception))
        self.assertNotIn("AnylocDdiFailed", str(caught.exception))

    async def test_dropped_tunnel_is_retried_by_the_caller(self):
        self.auto_mount_errors = [ConnectionResetError("reset")]
        with self.assertRaises(live_location.DdiConnectionLost):
            await self.ensure()


class CryptexRestoreDir(unittest.TestCase):
    def setUp(self):
        self.saved = (live_location.get_home_folder, live_location.load_cryptex1_assets, live_location.fetch_cryptex_ddi)
        self.tmp = tempfile.TemporaryDirectory()
        live_location.get_home_folder = lambda: Path(self.tmp.name)
        live_location.fetch_cryptex_ddi = lambda: "downloaded"

    def tearDown(self):
        live_location.get_home_folder, live_location.load_cryptex1_assets, live_location.fetch_cryptex_ddi = self.saved
        self.tmp.cleanup()

    def test_downloads_when_missing(self):
        self.assertEqual(live_location.cryptex_restore_dir(), "downloaded")

    def test_reuses_a_readable_copy_whatever_its_build(self):
        cached = Path(self.tmp.name) / "Xcode_iOS_DDI_Cryptex"
        cached.mkdir()
        (cached / "BuildManifest.plist").write_bytes(plistlib.dumps({"ProductBuildVersion": "27B52"}))
        live_location.load_cryptex1_assets = lambda path: None
        self.assertEqual(live_location.cryptex_restore_dir(), cached)

    def test_downloads_again_when_the_copy_is_broken(self):
        cached = Path(self.tmp.name) / "Xcode_iOS_DDI_Cryptex"
        cached.mkdir()
        (cached / "BuildManifest.plist").write_bytes(b"broken")

        def broken(path):
            raise FileNotFoundError("Image.dmg")

        live_location.load_cryptex1_assets = broken
        self.assertEqual(live_location.cryptex_restore_dir(), "downloaded")


class ManifestCovers(unittest.TestCase):
    def test_skips_the_chipless_cryptex_entry(self):
        self.assertTrue(live_location.manifest_covers(manifest(0x8150), COVERED))
        self.assertFalse(live_location.manifest_covers(manifest(0x8150), NEWEST))

    def test_real_cached_manifest(self):
        path = Path.home() / ".pymobiledevice3" / "Xcode_iOS_DDI_Personalized" / "BuildManifest.plist"
        if not path.exists():
            self.skipTest("no cached personalized image on this computer")
        real = plistlib.loads(path.read_bytes())
        chips = {int(i["ApChipID"], 0) for i in real["BuildIdentities"] if "ApChipID" in i}
        board = next(int(i["ApBoardID"], 0) for i in real["BuildIdentities"] if i.get("ApChipID") == "0x8150")
        self.assertTrue(live_location.manifest_covers(real, {"BoardId": board, "ChipID": 0x8150}))
        self.assertNotIn(0x8160, chips)
        self.assertFalse(live_location.manifest_covers(real, {"BoardId": board, "ChipID": 0x8160}))


if __name__ == "__main__":
    sys.exit(unittest.main())
