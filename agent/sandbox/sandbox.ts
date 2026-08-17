import { defineSandbox } from "eve/sandbox";

export default defineSandbox({
  async bootstrap({ use }) {
    const sandbox = await use();
    const run = async (command: string) => {
      const r = await sandbox.run({ command });
      if (r.exitCode !== 0) throw new Error(`sandbox command failed (exit ${r.exitCode}): ${r.stderr}`);
    };
    await run("command -v python3 >/dev/null 2>&1 || (sudo apt-get update -qq && sudo apt-get install -y -qq python3 python3-pip)");
    await run("command -v python >/dev/null 2>&1 || sudo ln -sf $(command -v python3) /usr/local/bin/python");
    await run("python -m pip install --quiet matplotlib");
  },
});
