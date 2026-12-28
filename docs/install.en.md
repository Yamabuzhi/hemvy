# Install Hemvy

Allow half an hour the first time. You need:

- **Homey Pro** that supports API keys. Sign in at https://my.homey.app and check that **API Keys** exists under Settings. Homey Bridge and Homey Cloud are not supported.
- **Raspberry Pi 4 or 5** (or another computer with Debian or Ubuntu) on the same network as Homey.
- A power supply, and a memory card or preferably an SSD.

## 1. Prepare your Raspberry Pi

1. Get **Raspberry Pi Imager** from https://www.raspberrypi.com/software/ and start it.
2. Choose your model, **Raspberry Pi OS Lite (64-bit)** and your memory card. Everything on the card is erased.
3. Choose to edit the settings. Fill in a name such as `hemvy`, a user with a good password, your Wi-Fi, and turn on SSH.
4. Write the card, put it in your Pi and connect the power. Wait a couple of minutes.
5. Open a terminal on your computer and sign in: `ssh user@hemvy.local`

## 2. Create the key in Homey

1. Open https://my.homey.app and go to **Settings → API Keys**.
2. Create a new key called `Hemvy`.
3. Give it only what is needed: **view devices**, **control devices**, **view zones**, and **view users and presence**. Without the last one, everything works except who is home.
4. Copy the key. It may be shown only once. Never send it to anyone.

## 3. Install

Run this on your Pi. It downloads the latest version, unpacks it and installs it:

```
curl -L https://github.com/Yamabuzhi/hemvy/archive/refs/heads/main.tar.gz | tar xz
cd hemvy-main
sudo bash install.sh
```

When it is done you see an **address** and a **start code**. The code can be shown again with `hemvy code`.

## 4. First start

1. Open the address on a phone, tablet or computer at home, for example `http://192.168.1.30:8420`.
2. Type the start code, choose a password, and fill in Homey's address and the key.
3. Go to **Settings**, choose a place for the weather, and untick what you do not want to see.
4. Under **Your house**, choose floors, roof, walls and garage. Also check where the rooms are, since Hemvy guesses the floor from the zones in Homey.
5. Set the lights the way you like them and save that as a scene.

## 5. Add your floor plan (optional)

Go to **Settings → Add floor plan and pictures**.

1. Choose a picture of the floor plan for each floor. If it is a PDF, take a screenshot. Photos of the house from outside help too.
2. Draw the rooms yourself: press **Mark the house in the picture**, drag a box around the outer walls, add the rooms and drag them into place. The side with the front door should be at the bottom; if not, press **Turn**.
3. Or let your own AI suggest everything: choose the service, paste your API key, choose a model and press **Suggest my house**.
4. Check the rooms and press **Save**.

You can use Claude, OpenAI, Google Gemini or your own server such as Ollama. The model must be able to read pictures. You create the key on the website of the service, and the service may charge you. The pictures and the names of your rooms are sent to the service only when you press the button. From the outside the house is always drawn as a rectangle.

**Tip:** give both Homey and your Pi a fixed address in the router, so nothing stops working when the router restarts. On a phone you can choose "Add to home screen".

## Update

Run the same three lines as in step 3 again. Your settings are kept. If the new version does not start, the old one is put back.

## Back up

`hemvy backup` saves the settings in `/var/backups/hemvy`. The file contains your key, so keep it safe.

## If something does not work

| What happens | Try this |
|---|---|
| The page does not open | Run `hemvy status`. Check that the phone is on the same Wi-Fi and not on mobile data or a VPN. |
| No Homey was found | Check the address in the Homey app. Homey and your Pi must be on the same network, not the guest network. |
| Homey did not accept the key | Create a new key and copy all of it. |
| The key is not allowed | Create a new key with the permissions in step 2. |
| A light is missing | Check that the device has the type light in Homey. |
| Lost password | Run `hemvy reset-password` and open the page again with the new code. Leave the Homey address empty to keep the connection. |
| Anything else | Run `hemvy log` and read the last lines. |

## Remove

Go into the `hemvy-main` folder. `sudo bash uninstall.sh` removes the program but keeps the settings. Add `--settings` to remove everything. Then remove the key in Homey.
