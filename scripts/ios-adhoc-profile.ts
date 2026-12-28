import { writeFileSync } from "node:fs";
import { ascCredentialsFromEnv, createAscClient } from "../src/lib/ios-adhoc/app-store-connect";
import { IOS_ADHOC_BUNDLE_ID, IOS_ADHOC_TUNNEL_BUNDLE_ID } from "../src/lib/ios-adhoc/config";

const PROFILE_NAME = "Anyloc AdHoc";
const TUNNEL_PROFILE_NAME = "Anyloc Tunnel AdHoc";

async function main() {
  const [outProfile, outUdids, outTunnelProfile] = process.argv.slice(2);
  const certificateId = process.env.ASC_DISTRIBUTION_CERT_ID?.trim();

  if (!outProfile || !outUdids || !certificateId) {
    console.error("Usage: ASC_DISTRIBUTION_CERT_ID=… tsx scripts/ios-adhoc-profile.ts <out.mobileprovision> <out-udids.json> [<out-tunnel.mobileprovision>]");
    process.exit(1);
  }

  const asc = createAscClient(ascCredentialsFromEnv());
  const devices = await asc.listEnabledIosDevices();

  if (!devices.length) {
    throw new Error("Aucun iPhone enregistré sur le compte Apple.");
  }

  const writeProfile = async (name: string, bundleIdId: string, path: string) => {
    await asc.deleteProfilesNamed(name);
    const content = await asc.createAdhocProfile({
      name,
      bundleIdId,
      certificateId,
      deviceIds: devices.map((device) => device.id),
    });
    writeFileSync(path, Buffer.from(content, "base64"));
  };

  if (outTunnelProfile) {
    const app = await asc.ensureVpnBundleId(IOS_ADHOC_BUNDLE_ID, "Anyloc");
    const tunnel = await asc.ensureVpnBundleId(IOS_ADHOC_TUNNEL_BUNDLE_ID, "Anyloc Tunnel");
    await writeProfile(PROFILE_NAME, app, outProfile);
    await writeProfile(TUNNEL_PROFILE_NAME, tunnel, outTunnelProfile);
  } else {
    await writeProfile(PROFILE_NAME, await asc.findBundleIdId(IOS_ADHOC_BUNDLE_ID), outProfile);
  }

  writeFileSync(outUdids, JSON.stringify(devices.map((device) => device.udid)));
  console.log(`Profil ad hoc généré pour ${devices.length} iPhone(s).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
