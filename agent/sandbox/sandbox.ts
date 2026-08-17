import { defineSandbox } from "eve/sandbox";

export default defineSandbox({
  async bootstrap({ use }) {
    const sandbox = await use();
    await sandbox.run({
      command:
        "command -v python3 >/dev/null 2>&1 || (sudo apt-get update -qq && sudo apt-get install -y -qq python3 python3-pip)",
    });
    await sandbox.run({
      command:
        "command -v python >/dev/null 2>&1 || sudo ln -sf $(command -v python3) /usr/local/bin/python",
    });
    await sandbox.run({ command: "python -m pip install --quiet matplotlib" });
  },
});
