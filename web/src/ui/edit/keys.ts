/** Every keyboard shortcut, for the list. The keys themselves are handled in App.tsx and timeline/Timeline.tsx. */
export const KEYS: { name: string; keys: [string, string][] }[] = [
  { name: 'Playing', keys: [['Space', 'Play or pause'], ['←', 'One picture back'], ['→', 'One picture forward'], ['Shift →', 'One second forward'], ['Home', 'Go to the start'], ['End', 'Go to the end'], ['↑', 'Cut before'], ['↓', 'Next cut']] },
  { name: 'Cutting', keys: [['S', 'Split at the playhead'], ['Q', 'Delete left of the playhead'], ['W', 'Delete right of the playhead'], ['Del', 'Delete'], ['V', 'Switch a clip off or on'], ['M', 'Marker']] },
  { name: 'Clips', keys: [['Ctrl C', 'Copy'], ['Ctrl X', 'Cut'], ['Ctrl V', 'Paste'], ['Ctrl D', 'Duplicate'], ['Ctrl A', 'Select everything'], ['Ctrl G', 'Group'], ['Ctrl Shift G', 'Ungroup'], ['Ctrl Alt C', 'Copy the look'], ['Ctrl Alt V', 'Paste the look'], [',', 'Clip before'], ['.', 'Next clip'], ['Esc', 'Select nothing']] },
  { name: 'Keys', keys: [['K', 'Add or remove a key at the playhead'], ['Shift K', 'Set keys by themselves, on or off'], ['[', 'Key before'], [']', 'Next key'], ['Ctrl C', 'Copy the chosen keys'], ['Ctrl V', 'Paste them at the playhead'], ['Del', 'Delete the chosen keys'], ['Alt →', 'Move them one picture on']] },
  { name: 'Timeline', keys: [['L', 'Linked clips on or off'], ['P', 'Close gaps on or off'], ['N', 'Snapping on or off'], ['=', 'Zoom in'], ['-', 'Zoom out'], ['Shift Z', 'Fit everything']] },
  { name: 'Project', keys: [['Ctrl Z', 'Undo'], ['Ctrl Shift Z', 'Redo'], ['Ctrl E', 'Export'], ['Ctrl K', 'Type an edit'], ['?', 'This list']] },
];
