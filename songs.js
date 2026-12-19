'use strict';
// Built-in songs: chords only. One line per section; bars split by "|";
// several chords in a bar share it equally; "." holds the previous chord; "xN" repeats the line.
const SETLIST = [
  { title: 'Setlist 1', key: 5, tempo: 118, beats: 4, text: `
[Intro] F | F | F | F
Dm | Bb | F | F x2
[Verse 1] Dm | Bb | F | F x2
[Pre-chorus] Dm | Dm | Bb | Bb
[Chorus] Dm | Bb | F | F x2
Dm | Bb | F | C
Dm | Bb | F | F . . C/E
[Turnaround] F | F | F | F
[Verse 2] Dm | Bb | F | F x2
[Pre-chorus] Dm | Dm | Bb | Bb
[Chorus] Dm | Bb | F | F x2
Dm | Bb | F | C
Dm | Bb | F | F . . C/E
[Bridge] Dm | Bb | F | C x4
Dm | Bb | F/A | C
[Chorus] Dm | Bb | F | F x2
[Ending] Dm | Bb | F | C
Dm | Bb | F | F
[Outro] F | F | F | F | F` },
  { title: 'Setlist 2', key: 5, tempo: 100, beats: 4, text: `
[Verse 1] F | F | Bbsus2 | Bbsus2 | Dm | C | Bbsus2 | Bbsus2
[Verse 2] F | F | Bbsus2 | Bbsus2 | Dm | C | Bbsus2 | Bbsus2
[Chorus] F | F | Bb | Bb | Dm | Dm | C | C
F | F | Bb | Bb | Dm | Dm | C | N.C.
[Instrumental] F | F | Bbsus2 | Bbsus2
[Verse 3] F | F | Bbsus2 | Bbsus2 | Dm | C
[Verse 4] F | F | Bbsus2 | Bbsus2 | Dm | C | Bbsus2 | Bbsus2
[Chorus] F | F | Bb | Bb | Dm | Dm | C | C
F | F | Bb | Bb | Dm | Dm | C | N.C.
[Bridge] F | F | Bbsus2 | Bbsus2 x3
Dm | F | Bbsus2 | Bbsus2
[Chorus] F | F | Bb | Bb | Dm | Dm | C | C
F | F | Bb | Bb | Dm | Dm | C | N.C.
[Ending] F | F | Bbsus2 | Bbsus2 x2
F` },
  { title: 'Setlist 3', key: 0, tempo: 68, beats: 4, text: `
[Verse 1] C | C | F | Am G | Am | G/B C | F | Am G
[Chorus 1] C | G | Am . . G | F | C/E | G | Am . . G | F
[Verse 2] C | C | F | Am G | Am | G/B C | F | Am G
[Chorus 2] C | G | Am . . G | F | C/E | G | Am . . G | F
Am . . G | F
[Instrumental] F | G | Am7 | Em x2
F | G | Am7 | G
[Bridge 1] F | G | Am7 | Em7 | F | G | Am7 | G
[Bridge 2] F | G | Am7 | Em7 | F | G | Am7 | G
[Chorus 3] C | G | Am7 . . G | F | C/E | G | Am7 . . G | F
[Ending] Am7 . . G | F x2
C` },
  { title: 'Setlist 4', key: 0, tempo: 75, beats: 4, text: `
[Verse 1] C | Gsus | Dm | Dm | C | Gsus | Fsus2 | Fsus2
C | Gsus | Dm | Dm | C | Gsus | Fsus2 | Fsus2 . G7sus .
[Chorus] C | G/B | C/E | F | C | G/B | C/E | F
Fsus2
[Verse 2] C | Gsus | Dm | Dm | C | Gsus | Fsus2 | Fsus2
C | Gsus | Dm | Dm | C | Gsus | Fsus2 | Fsus2 . G7sus .
[Chorus] C | G/B | C/E | F | C | G/B | C/E | F
[Bridge] G/B C/E | F x4
[Chorus] C | G/B | C/E | F | C | G/B | C/E | F
Fsus2 | C` },
  { title: 'Setlist 5', key: 0, tempo: 63, beats: 4, text: `
[Verse 1] C F | G F x3
C F | G
[Verse 2] C F | G F x3
C F | G
[Chorus] C F | G F x3
C F | G
[Verse 3] C F | G F x3
C F | G
[Chorus] C F | G F x3
C F | G
[Ending] C F | G | C F | G | C` },
  { title: 'Setlist 6', key: 0, tempo: 54, beats: 6, text: `
[Verse] C | C | Em7 | Em7 | F2 | F2 | Dm7 C/E | F2 F2/G
C | C | Em7 | Em7 | F2 | F2 | Dm7 C/E | F2 F2/G
[Chorus 1] C C2 | Csus C | F2 | F2/G x3
C C2 | Csus C | F2 | F2
[Verse] C | C | Em7 | Em7 | F2 | F2 | Dm7 C/E | F2 F2/G
C | C | Em7 | Em7 | F2 | F2 | Dm7 C/E | F2 F2/G
[Chorus 2] C C2 | Csus C | F2 | F2/G x3
C C2 | Csus C | F2 | F2
[Interlude] Dm7 C/E | F x2
Dm7 C/E | F F2/G
[Chorus 1] C C2 | Csus C | F2 | F2/G x3
C C2 | Csus C | F2 | F2
[Ending] C C2 | Csus C | F2 | F2 | C` },
  { title: 'Setlist 7', key: 0, tempo: 74, beats: 4, text: `
[Intro] C | C | Am7 | Am7
[Verse 1] C | C . Csus C | Am7 | Am7 . F2/A Am7 | F | F | C . Csus . | C
[Verse 2] C | C . Csus C | Am7 | Am7 . F2/A Am7 | F | F | C | Csus . C .
[Chorus] G | C/E F | C | C . Csus C x2
[Verse 3] C | C . Csus C | Am7 | Am7 . F2/A Am7 | F | F | C | Csus . C .
[Chorus] G | C/E F | C | C . Csus C x2
[Verse 4a] C | C . Csus C | Am7 | Am7 . F2/A Am7 | F | F2 | C | Csus2 . C .
C | C . Csus C | Am7 | Am7 . F2/A Am7 | F | F2 | C | Csus . C .
[Verse 4b] C | Csus . Gsus/D C/E | Am7 | F2/A . Em/B C | F | F | C | C
[Chorus] G | C/E F | C | C . Csus C x2
[Verse 1b] C | C . Cmaj7 C | Am | Am . Am2 Am | F | F2 | C | C` },
];
// Generic patterns: written in C, played in whatever key is selected.
const PATTERNS = [
  { title: 'Pop  I–V–vi–IV', text: 'C | G | Am | F' },
  { title: '50s  I–vi–IV–V', text: 'C | Am | F | G' },
  { title: 'Canon (8 bars)', text: 'C | G | Am | Em | F | C | F | G' },
  { title: 'Jazz  ii–V–I', text: 'Dm7 | G7 | Cmaj7 | Cmaj7' },
  { title: '12-bar blues', text: 'C7 | C7 | C7 | C7 | F7 | F7 | C7 | C7 | G7 | F7 | C7 | G7' },
  { title: 'Minor  i–VI–III–VII', text: 'Cm | Ab | Eb | Bb' },
];
