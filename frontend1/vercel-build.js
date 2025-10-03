const { spawnSync } = require('child_process');

const runCommand = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit', shell: false });

const npmExecPath = process.env.npm_execpath;
const nodeExecPath = process.execPath;

const execPackageManager = (subCommandArgs) => {
  if (npmExecPath) {
    return runCommand(nodeExecPath, [npmExecPath, ...subCommandArgs]);
  }

  return runCommand('npm', subCommandArgs);
};

const installResult = execPackageManager(['install', '--legacy-peer-deps']);

if (installResult.status !== 0) {
  process.exit(installResult.status ?? 1);
}

const buildResult = execPackageManager(['run', 'build']);

process.exit(buildResult.status ?? 0);