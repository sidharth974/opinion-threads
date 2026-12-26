# End-to-end smoke flows (Maestro)

Unverified: written against the UI labels but never run on a device from this repo's CI.
Google/Apple sign-in cannot be automated, so sign in once on the device/emulator, then run the flows
(they use `launchApp` without clearing state).

```bash
curl -Ls "https://get.maestro.mobile.dev" | bash
maestro test .maestro            # all flows
maestro test .maestro/vote.yaml  # one flow
```
