# Door 2 Door

Voice-first Bengaluru trip guidance for BTM 3rd Cross ↔ Phoenix Marketcity. Theme: Public infrastructure and civic services.

## Run on your computer

1. On GitHub choose **Code → Download ZIP**, then extract it. Alternatively run `git clone https://github.com/Bansidhar-org/Door-2-Door.git`.
2. Open a terminal in the extracted or cloned folder containing `index.html`.
3. With Python 3 installed, run `python3 -m http.server 8000 --bind 127.0.0.1` on macOS/Linux or `py -3 -m http.server 8000 --bind 127.0.0.1` on Windows.
4. Open http://localhost:8000 in Chrome or Edge. Use Ctrl+C in the terminal to stop.

No package installation, developer accounts, API keys, or environment files are needed. The local trip instructions and text command field work if the external map or fonts cannot load. For a phone deployment serve the files over HTTPS.

## Try the trip

Tap **Tap to speak**, allow the microphone, and say “Take me to Phoenix”. Say “Which bus?”, “Next step”, “Repeat”, then “Take me home”. Each step has directions. You can also say “High comfort” to choose a direct cab outbound. The default outbound example uses BMTC 500-A or 500-L, the Purple Line from KR Puram to Singayyanapalya, and the walk to the mall.

Speech input uses your browser's recognition service and may require internet access. Spoken replies use device text-to-speech. Browser, language, microphone permission, and device support vary. If voice is unavailable, type the same commands into **Your words**. The voice demo uses English (India).

Route comparisons include clearly labelled sample times and fares. The midday rider example and evening return are historical examples. Open Maps or an operator to check directions, service, prices and bookings. The map uses Leaflet and OpenStreetMap. No booking or payment is made by this prototype.

Ask “From BTM which metro do I pick?” to start at BTM Layout Metro. Follow up with “Where do I change?” or “Next step”. Ask “Which metro after the bus?” for the KR Puram boarding point. The voice box and route chat share the trip and your place in it. The guide uses local route data and works without an AI API key.
