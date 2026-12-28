# Security

Hemvy is made for the home network.

- Do not forward its port in your router. Use a VPN to your home if you need it from outside.
- The page itself is sent without encryption (http) inside your home network. Use a password that you do not use anywhere else.
- Give the Homey key only the permissions listed in the guide. You can remove the key in Homey at any time.
- `hemvy backup` makes a file that contains your Homey key, your AI key if you have connected one, and the pictures of your house. Do not share it, and never attach it to a bug report.

## Your own AI

Connecting an AI is optional, and nothing is sent before you press the button that suggests your house. Then Hemvy sends the pictures you have added and the names of your rooms to the service you chose, and nothing else. What the service does with them follows its own terms. The answer can only change how the house is drawn, never your devices, and nothing is saved until you press Save. Set a spending limit at the service, and remove the key there when you no longer use it. If you want nothing to leave your home, use a model on your own server or draw the rooms yourself.

Found a hole? Open an issue that only says you have found a security problem, without any details, and you will get a private way to describe it.
