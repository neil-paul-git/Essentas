# Frontend testing guide

How to run the Expo app on a real phone or on the PC, against the local or the deployed backend.

The deployed backend is the simplest: set `EXPO_PUBLIC_API_URL` to the Cloud Run service URL
(see [deployment.md](deployment.md)) and skip the IP and firewall steps. Use the local backend
to test backend changes that aren't deployed yet.

## Which IP to use

Run `ipconfig` and find the **"Wireless LAN adapter Wi-Fi"** section. Use its
**IPv4 Address** (usually `192.168.x.x` or `10.x.x.x`). Ignore:

- `vEthernet (WSL)` / `Hyper-V`: virtual adapters only the PC can reach
- "Default Gateway": that's the router
- `127.0.0.1` / `localhost`: on a phone, that means the phone itself

Then in `mobile/.env`:

```
EXPO_PUBLIC_API_URL=http://192.168.1.37:8000
```

The value is baked in when the app is built, so restart with `npx expo start -c`
after changing it (`-c` clears the cache).

## Changing networks

The IP changes on every network, and the home router can reassign it now and then.

- At home: set a DHCP reservation in the router so the PC always gets the same IP.
- Possible improvement (not built yet): Expo Go already knows the PC's IP because it
  loaded the app from it. The app could read it from `expo-constants`
  (`Constants.expoConfig?.hostUri`) and use the same IP on port 8000, so `.env` would
  only be needed to point at a deployed backend.

## Real phone with Expo Go

1. Phone and PC on the same Wi-Fi.
2. From `backend/`: `uvicorn app.main:app --reload --host 0.0.0.0`
3. From `mobile/`: `npx expo start`, then scan the QR code (Expo Go on Android,
   Camera app on iPhone).
4. If it can't connect, check Windows Firewall:
   - Windows blocks incoming connections on networks marked **Public**. Set the Wi-Fi
     network to **Private** (Settings > Network & internet > Wi-Fi > the network).
   - Allow Python and Node through the firewall when Windows asks.
5. Quick check: open `http://<pc-ip>:8000/api/v1/health` in the phone's browser.
   If that loads, the app will connect too.
6. If Expo Go says the project is incompatible, update Expo Go from the app store
   so it supports the project's Expo SDK version (see `expo` in `mobile/package.json`).

## Campus Wi-Fi

Often won't work. Campus networks usually block devices from talking to each other
("client isolation"), and Windows treats them as Public. Options:

- **Phone hotspot (easiest):** connect the PC to the phone's hotspot. Use the PC's IP
  on the hotspot (same Wi-Fi section in `ipconfig`).
- **`npx expo start --tunnel`:** loads the app over the internet, but only tunnels the
  app itself, not the backend on port 8000, so the API calls still fail without a
  second tunnel. Needs `@expo/ngrok` (a new dependency, so agree on it first).
- **Use the deployed backend:** the API calls then work on any network. The phone still has to
  load the app from the PC, so combine it with `--tunnel` or a hotspot.

## On the PC

- **Android Emulator (main option on Windows):**
  1. Install Android Studio (free).
  2. In Device Manager, create a virtual device: a phone (e.g. Pixel) or a tablet
     (e.g. Pixel Tablet).
  3. Start it, run `npx expo start`, press `a`. Expo installs Expo Go on the emulator
     and opens the app.
  4. Inside the emulator, `10.0.2.2` means "the PC", so
     `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000` always works, on any network.
- **iOS Simulator:** needs a Mac. Not available on Windows.
- **Web browser (press `w`):** fine for a rough look at layout using Chrome DevTools'
  phone and tablet view. It doesn't behave like a phone: camera and secure storage
  differ, and the backend would need CORS enabled for the browser to call it. Web is
  out of scope, so only use it for previews.

## Recommended setup

- Day to day, and on campus: Android Emulator.
- To try it on a real phone away from home: phone hotspot.
