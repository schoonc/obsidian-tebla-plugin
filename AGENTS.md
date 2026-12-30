# AGENTS.md

## Node.js environment

- Use the Node.js version specified in `.node-version`.
- The shell's default version may differ from `.node-version`. Activate it with a single command, with the gate inside the same chain — otherwise bash silently skips a non-existent directory and node falls back to the system one:

  ```bash
  export PATH="$HOME/.nvm/versions/node/v$(cat .node-version)/bin:$PATH" && [ "$(node --version)" = "v$(cat .node-version)" ] || { echo "node not activated"; exit 1; }
  ```
- Use the npm package manager.
- Do not install, upgrade, or remove any dependencies (neither locally via `npm install`/`npm uninstall`, nor globally, nor by downloading through `npx`). Use only packages already installed in the project (`npm run` or `npx --no-install`). If a package needed for the task is missing — stop and report it to the user.
- Do not install Node.js yourself and do not change global environment settings (including `nvm alias default`); if the required version cannot be activated — stop and report it to the user.
