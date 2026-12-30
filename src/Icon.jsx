const icons = {
  controls: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  music: 'M9 17V5l11-2v12M9 9l11-2M9 17.5a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0m11-2a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  shuffle: 'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2.1 0 3.6-1.6 5.2-3.6M14 9.6C15.6 7.6 17 6 19 6h2m-3-3 3 3-3 3',
  pause: 'M8 5v14m8-14v14',
  upload: 'M12 15V3M7 8l5-5 5 5M4 16v4h16v-4',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  share: 'M12 15V3m-5 5 5-5 5 5M6 11H4v10h16V11h-2',
  replay: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  skip: 'M5 5l10 7-10 7zM19 5v14',
  play: 'M6 4l13 8-13 8z',
  minus: 'M5 12h14',
  reset: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18L18 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  chevron: 'M6 9l6 6 6-6',
  panelClose: 'M3 4h18v16H3zM15 4v16M8 9l3 3-3 3',
  panelOpen: 'M3 4h18v16H3zM15 4v16M11 9l-3 3 3 3',
  save: 'M5 12l5 5L20 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  logout: 'M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5',
  external: 'M10 5H4v15h15v-6M13 4h7v7M20 4l-10 10',
  pen: 'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  heart: 'M12 21 3.7 12.5a5.7 5.7 0 0 1 8.3-7.8 5.7 5.7 0 0 1 8.3 7.8Z',
  family: 'M3 10l9-7 9 7v11H3zM9 21v-8h6v8',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
  party: 'M12 21s7-7.1 7-12a7 7 0 1 0-14 0c0 4.9 7 12 7 12ZM14.5 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  envelope: 'M3 5h18v14H3zM3 6l9 7 9-7',
}

export function Lotus() {
  return (
    <svg className="lotus-mark" viewBox="0 0 56 46" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M28 38C16 27 16 16 28 4c12 12 12 23 0 34Z" />
      <path d="M28 38C16 35 9 26 9 12c5 1 8 3 11 6M28 38c12-3 19-12 19-26-5 1-8 3-11 6" />
      <path d="M28 38Q9 39 2 23q5 0 11 3m15 12q19 1 26-15-5 0-11 3M16 42q12-4 24 0" />
    </svg>
  )
}

export default function Icon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icons[name]} /></svg>
}
