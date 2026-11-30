/** Música de fondo (descargada de chosic.com). Todas con licencia libre; los créditos se muestran en el juego. */
export interface Track {
  file: string;
  title: string;
  author: string;
  license: 'CC BY 4.0' | 'CC BY 3.0' | 'CC0';
}

export const TRACKS: Track[] = [
  { file: 'one-bard-band.mp3', title: 'One Bard Band', author: 'Alexander Nakarada', license: 'CC BY 4.0' },
  { file: 'tavern-brawl.mp3', title: 'Tavern Brawl', author: 'Alexander Nakarada ft. Kevin MacLeod', license: 'CC BY 4.0' },
  { file: 'forest-walk.mp3', title: 'Forest Walk', author: 'Alexander Nakarada', license: 'CC BY 4.0' },
  { file: 'adventure.mp3', title: 'Adventure', author: 'Alexander Nakarada', license: 'CC BY 4.0' },
  { file: 'now-we-ride.mp3', title: 'Now We Ride', author: 'Alexander Nakarada', license: 'CC BY 4.0' },
  { file: 'old-tower-inn.mp3', title: 'Medieval: The Old Tower Inn', author: 'RandomMind', license: 'CC0' },
  { file: 'kings-feast.mp3', title: "Medieval: King's Feast", author: 'RandomMind', license: 'CC0' },
  { file: 'market-day.mp3', title: 'Market Day', author: 'RandomMind', license: 'CC0' },
  { file: 'exploration.mp3', title: 'Medieval: Exploration', author: 'RandomMind', license: 'CC0' },
  { file: 'rejoicing.mp3', title: 'Medieval: Rejoicing', author: 'RandomMind', license: 'CC0' },
  { file: 'fireside-tales.mp3', title: 'Fireside Tales', author: 'Darren Curtis', license: 'CC BY 3.0' },
  { file: 'ale-and-anecdotes.mp3', title: 'Ale And Anecdotes', author: 'Darren Curtis', license: 'CC BY 3.0' },
  { file: 'a-robust-crew.mp3', title: 'A Robust Crew', author: 'Darren Curtis', license: 'CC BY 3.0' },
  { file: 'minstrels-song.mp3', title: "Minstrel's Song", author: 'Keys of Moon', license: 'CC BY 4.0' },
  { file: 'bustling-village.mp3', title: 'Bustling Village', author: 'PeriTune', license: 'CC BY 4.0' },
];
