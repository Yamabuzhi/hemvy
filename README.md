# Hemvy

A home dashboard for Homey Pro that runs on a Raspberry Pi and stays at home. *[På svenska](README.sv.md)*

![The front page with a made-up home](docs/images/home.jpg)

- A 3D house on the front page. Choose floors, roof, walls and garage so it looks like yours, look inside each floor and tap a room to turn it on or off
- Upload your floor plan and draw the rooms on top, or let your own AI (Claude, OpenAI, Gemini or your own server) suggest the house
- Windows glow where lights are on, the garden follows the season and the weather, and electricity moves between grid, sun, battery and house
- An energy page with today's curve and what uses the most right now
- Lights and dimming, scenes, climate, doors, locks, alarms, batteries, who is home, weather
- Works on wall tablets, phones and computers, in English and Swedish, light and dark
- Demo with a made-up home, so you can try it without a Homey

**[Install guide](docs/install.en.md)**

| Draw the rooms on your floor plan | See them in 3D |
|---|---|
| ![Drawing rooms](docs/images/plan.jpg) | ![Rooms in 3D](docs/images/rooms.jpg) |

## Try it in one minute

You need Python 3.9 or newer. Nothing else is installed.

```
python3 -m hemvy --data ./demo-home
```

Open http://localhost:8420, choose "Demo", and get the start code with `python3 -m hemvy --data ./demo-home --code`.

## Safe by design

- Your Homey key is stored on your own computer and is never sent to the web page.
- Only lights can be changed. Locks, alarms and sensors are only shown.
- Everything needs a password. Visitors from outside the home network are refused.
- No tracking. Only the weather is fetched from the internet, with rounded coordinates. If you connect your own AI, the pictures of the house and the names of the rooms are sent to it, but only when you press the button.

Do not open Hemvy to the internet with port forwarding. See [SECURITY.md](SECURITY.md).

## Good to know

This is an early version of a hobby project, without any promise of support. The part that lets an AI suggest your house has so far only been tested against a test server, so check the suggestion before you save it. It is not made or approved by Athom or Homey.
Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), free for non-commercial use.
Included: [Three.js](https://threejs.org/) (MIT) and textures from [Poly Haven](https://polyhaven.com/) (CC0). Both are served from your own Pi.

Run the tests with `python3 -m unittest discover -s tests`.
