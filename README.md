# Accompanist

A phone-friendly web app that plays a piano accompaniment, with a strings layer, while you play or sing along.

- Set key, time signature (4/4, 3/4 or 6/8), tempo and accompaniment style
- Build a chord progression bar by bar, type a whole song as text, or load a built-in song or pattern
- Several chords per bar, slash chords (C/E), sus/2/7 chords and rests (N.C.); save your own songs on the phone
- Section buttons (Intro, Verse, Chorus, Bridge…) to start from or jump to any part while playing
- Song presets with named sections (verse, chorus, bridge); start playback from any bar
- Strings pad follows the chords; separate piano/strings volume, optional high strings
- Silent visual tempo guide: big numbered beat lights, screen-edge flash and a full-screen count-in; loop
- Auto sync: measures the speaker delay with the microphone so the lights match what you hear
- Drum click track (kick, snare, hi-hat) with its own volume; click-only mode runs the chart, lights and drums while you play the song yourself
- Warm pad layer alongside the strings, each with its own volume
- Follow mode: listens to your piano through the microphone and holds strings on the chord it hears
- Recorded piano and string-ensemble samples; works offline once installed

## Run

It is plain HTML/CSS/JS with no build step. Serve the folder and open it:

    python3 -m http.server 8000

To use it on a phone, host it over HTTPS (e.g. GitHub Pages) and choose "Add to Home Screen".

## Song text format

    [Verse] C | C . Csus C | Am7 | F2/A G
    [Chorus] F | G | Am | Em x2

`[Name]` starts a section, `|` separates bars, chords in one bar share it equally, `.` holds the previous
chord, `x2` at the end of a line repeats it, `N.C.` is a rest. Built-in songs live in `songs.js` (chords only).

## Sounds

- Piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0), via the Tone.js audio collection, trimmed to 6 s.
- Warm pad: "Pad 2 (warm)" from the same FluidR3 GM soundfont.
- Strings: "String Ensemble 1" from the FluidR3 GM soundfont (CC BY 3.0), via gleitz/midi-js-soundfonts.
- Drums: acoustic kit from the Web Audio samples collection (cwilso/web-audio-samples), via the Tone.js audio collection.
