#!/usr/bin/env node

const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const projectRoot = path.resolve(__dirname, "..");
const derivedDataPath = path.join(os.tmpdir(), "adam-ios-device-build");

function parseArgs(argv) {
  const args = {
    configuration: "Debug",
    port: 8081,
    build: true,
    metro: true,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];

    if ((arg === "--device" || arg === "-d") && next) {
      args.device = next;
      index += 1;
    } else if ((arg === "--port" || arg === "-p") && next) {
      args.port = Number(next);
      index += 1;
    } else if (arg === "--configuration" && next) {
      args.configuration = next;
      index += 1;
    } else if (arg === "--no-build") {
      args.build = false;
    } else if (arg === "--no-metro") {
      args.metro = false;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!Number.isFinite(args.port)) {
    throw new Error("Expected --port to be a number.");
  }

  return args;
}

function printHelp() {
  console.log(`Run Adam on an iOS device using xcrun devicectl.

Usage:
  npm run ios -- [options]

Options:
  -d, --device <id|name>          Device identifier or name. Auto-detects when omitted.
  -p, --port <port>               Metro port. Default: 8081.
  --configuration <name>          Xcode configuration. Default: Debug.
  --no-build                      Reuse the app in /tmp/adam-ios-device-build.
  --no-metro                      Do not start Metro.
  -h, --help                      Show this help.
`);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: projectRoot,
      env: {
        ...process.env,
        DEVELOPER_DIR:
          process.env.DEVELOPER_DIR || "/Applications/Xcode.app/Contents/Developer",
      },
      stdio: options.stdio || "inherit",
    });

    let stdout = "";
    let stderr = "";

    if (child.stdout) {
      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });
    }

    if (child.stderr) {
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
    }

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const error = new Error(
          `${command} ${args.join(" ")} failed with exit code ${code}`
        );
        error.code = code;
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      }
    });
  });
}

function startMetro(port) {
  const expoBin = path.join(projectRoot, "node_modules", ".bin", "expo");
  const child = spawn(expoBin, ["start", "--dev-client", "--port", String(port)], {
    cwd: projectRoot,
    env: {
      ...process.env,
      DEVELOPER_DIR:
        process.env.DEVELOPER_DIR || "/Applications/Xcode.app/Contents/Developer",
    },
    stdio: "inherit",
  });

  child.on("error", (error) => {
    console.error(`Failed to start Metro: ${error.message}`);
  });

  return child;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readAppConfig() {
  const config = JSON.parse(
    fs.readFileSync(path.join(projectRoot, "app.json"), "utf8")
  );
  const expo = config.expo || {};
  const bundleIdentifier = expo.ios && expo.ios.bundleIdentifier;

  if (!bundleIdentifier) {
    throw new Error("Missing expo.ios.bundleIdentifier in app.json.");
  }

  return {
    appName: expo.name || "Adam",
    bundleIdentifier,
  };
}

function getLocalhostForDevice() {
  if (process.env.REACT_NATIVE_PACKAGER_HOSTNAME) {
    return process.env.REACT_NATIVE_PACKAGER_HOSTNAME.trim();
  }

  const candidates = Object.values(os.networkInterfaces())
    .flat()
    .filter(Boolean)
    .filter((entry) => entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address);

  return (
    candidates.find((address) => address.startsWith("192.168.")) ||
    candidates.find((address) => address.startsWith("10.")) ||
    candidates.find((address) => /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)) ||
    candidates[0] ||
    "127.0.0.1"
  );
}

function isDeviceIdentifier(value) {
  return /^[0-9a-f-]{8,}$/i.test(value);
}

function xcodeDestinationForDevice(device) {
  if (!device) {
    return "generic/platform=iOS";
  }

  return isDeviceIdentifier(device)
    ? `id=${device}`
    : `platform=iOS,name=${device}`;
}

function createTempJsonPath(prefix) {
  return path.join(
    os.tmpdir(),
    `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
  );
}

async function listDevices() {
  const jsonOutput = createTempJsonPath("adam-devicectl-devices");
  const logOutput = createTempJsonPath("adam-devicectl-log");

  await run(
    "xcrun",
    [
      "devicectl",
      "list",
      "devices",
      "--timeout",
      "10",
      "--json-output",
      jsonOutput,
      "--log-output",
      logOutput,
    ],
    { stdio: "pipe" }
  );

  const payload = JSON.parse(fs.readFileSync(jsonOutput, "utf8"));
  const devices = (payload.result && payload.result.devices) || [];

  return devices
    .map((device) => {
      const props = device.deviceProperties || {};
      const hardware = device.hardwareProperties || {};
      const connection = device.connectionProperties || {};

      return {
        id: device.identifier || props.identifier || device.udid,
        name: props.name || device.name || device.identifier,
        osType: props.osType || device.osType,
        state: props.state || device.state,
        productType: hardware.productType,
        pairingState: connection.pairingState,
      };
    })
    .filter((device) => {
      const osType = String(device.osType || "");
      const productType = String(device.productType || "");
      return (
        device.id &&
        (osType.includes("iOS") ||
          osType.includes("iPadOS") ||
          productType.startsWith("iPhone") ||
          productType.startsWith("iPad"))
      );
    });
}

async function resolveDevice(explicitDevice) {
  if (explicitDevice) {
    return {
      id: explicitDevice,
      buildDestination: xcodeDestinationForDevice(explicitDevice),
    };
  }

  let devices;
  try {
    devices = await listDevices();
  } catch (error) {
    throw new Error(
      [
        "Could not auto-detect an iOS device with devicectl.",
        'Pass one explicitly, for example: npm run ios -- --device "Geoffrey\'s iPhone"',
        error.stderr || error.message,
      ]
        .filter(Boolean)
        .join("\n\n")
    );
  }

  const device =
    devices.find((item) => String(item.state || "").toLowerCase() === "available") ||
    devices[0];

  if (!device) {
    throw new Error("No iOS device found. Connect a device or pass --device <id|name>.");
  }

  console.log(`Using iOS device: ${device.name} (${device.id})`);
  return {
    id: device.id,
    buildDestination: `id=${device.id}`,
  };
}

async function buildApp({ appName, configuration, buildDestination }) {
  console.log(`Building ${appName} for ${buildDestination}...`);

  await run("xcrun", [
    "xcodebuild",
    "-workspace",
    path.join("ios", `${appName}.xcworkspace`),
    "-scheme",
    appName,
    "-configuration",
    configuration,
    "-sdk",
    "iphoneos",
    "-destination",
    buildDestination,
    "-derivedDataPath",
    derivedDataPath,
    "build",
  ]);
}

function findAppPath(appName, configuration) {
  const expected = path.join(
    derivedDataPath,
    "Build",
    "Products",
    `${configuration}-iphoneos`,
    `${appName}.app`
  );

  if (fs.existsSync(expected)) {
    return expected;
  }

  const productsRoot = path.join(derivedDataPath, "Build", "Products");
  const queue = fs.existsSync(productsRoot) ? [productsRoot] : [];

  while (queue.length > 0) {
    const current = queue.shift();
    const entries = fs.readdirSync(current, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory() && entry.name === `${appName}.app`) {
        return entryPath;
      }
      if (entry.isDirectory() && !entry.name.endsWith(".app")) {
        queue.push(entryPath);
      }
    }
  }

  throw new Error(`Could not find ${appName}.app in ${productsRoot}.`);
}

async function installApp(deviceId, appPath) {
  console.log(`Installing ${appPath}...`);
  await run("xcrun", [
    "devicectl",
    "device",
    "install",
    "app",
    "--device",
    deviceId,
    appPath,
  ]);
}

async function launchApp({ deviceId, bundleIdentifier, port }) {
  const host = getLocalhostForDevice();
  const manifestUrl = `http://${host}:${port}`;
  const devClientUrl = `${bundleIdentifier}://expo-development-client/?url=${encodeURIComponent(
    manifestUrl
  )}`;

  console.log(`Launching ${bundleIdentifier} with ${manifestUrl}...`);

  try {
    await run("xcrun", [
      "devicectl",
      "device",
      "process",
      "launch",
      "--terminate-existing",
      "--device",
      deviceId,
      "--payload-url",
      devClientUrl,
      bundleIdentifier,
    ]);
  } catch (error) {
    console.warn(
      "Launching with the development URL failed; launching the app without a payload URL."
    );
    await run("xcrun", [
      "devicectl",
      "device",
      "process",
      "launch",
      "--terminate-existing",
      "--device",
      deviceId,
      bundleIdentifier,
    ]);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { appName, bundleIdentifier } = readAppConfig();
  const device = await resolveDevice(args.device);
  let metro;

  if (args.metro) {
    metro = startMetro(args.port);
    await wait(3000);
  }

  try {
    if (args.build) {
      await buildApp({
        appName,
        configuration: args.configuration,
        buildDestination: device.buildDestination,
      });
    }

    const appPath = findAppPath(appName, args.configuration);
    await installApp(device.id, appPath);
    await launchApp({
      deviceId: device.id,
      bundleIdentifier,
      port: args.port,
    });
  } catch (error) {
    if (metro) {
      metro.kill();
    }
    throw error;
  }

  if (metro) {
    console.log("Metro is running. Press Ctrl+C to stop.");
    await new Promise((resolve) => {
      metro.on("exit", resolve);
      process.on("SIGINT", () => {
        metro.kill("SIGINT");
      });
      process.on("SIGTERM", () => {
        metro.kill("SIGTERM");
      });
    });
  }
}

main().catch((error) => {
  console.error(error.message);
  if (error.stderr) {
    console.error(error.stderr);
  }
  process.exit(1);
});
