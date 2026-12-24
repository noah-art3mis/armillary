# Install Armillary for a local user

Keep the user’s credentials out of the agent session. Never request, read, paste or log keys. Do not inspect the clipboard, browser profile, network payloads, environment files or key directory. Stop screen sharing, recording and browser automation before handing over. If you cannot stop observation, have the user open the address privately after the session ends.

## Install

1. Use a trusted single-user computer with a local Docker engine and Docker Compose v2. Check `docker info` and `docker compose version`. If Docker is unavailable, help the user install or start Docker Desktop or their platform’s Docker Engine with Compose. Avoid remote Docker contexts.
2. Clone `https://github.com/noah-art3mis/armillary.git` into a stable directory or reuse the existing installation. Run all commands there. Compose uses the project name to find its library volume.
3. Run `docker compose pull` and then `docker compose up -d --no-build --wait`. If the public image is unavailable, build from the trusted checkout with `docker compose up -d --build --wait`. For a development branch use the build command directly.
4. Verify `docker compose ps` and `curl -fsS -o /dev/null http://127.0.0.1:3000/`. Keep the published port on loopback. The server checks the exact host and origin.
5. Hand over [Armillary](http://127.0.0.1:3000/) in the user’s normal browser. Ask the user to enter keys privately in Settings. OpenRouter enables live investigations. Exa is optional and its test search may incur a charge. Leave the agent disconnected during entry. A verbal confirmation is enough.

## Maintenance

- Stop with `docker compose stop`. Start again with `docker compose start`.
- For a backup, stop the service and use `docker compose cp armillary:/home/node/.armillary/local/cases $HOME/armillary-cases-backup` with a fresh private destination outside the checkout. Restart the service. Keep the backup private. It includes investigations and uploads. The keys are separate and must be entered again on a new installation.
- Before updating, back up cases. Fast-forward the trusted checkout with `git pull --ff-only`, then repeat the pull and start commands. For source builds repeat the build command. Keep the same project name. Never use `docker compose down -v` or prune volumes on a user installation.
- If startup fails, check Docker is running and port 3000 is free. Identify any conflicting service before asking the user whether to stop it. If the library looks empty, check the Compose project and volume names before making changes. If verification fails, have the user check the key and provider account privately.
