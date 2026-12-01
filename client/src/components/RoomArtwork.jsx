import { useState } from 'react';
import { DoorOpen } from 'lucide-react';
import { roomPhotoSource } from '../lib.js';

function Artwork({ source, name, large, eager }) {
  const [failed, setFailed] = useState(false);
  if (source && !failed) {
    return <img src={source} alt={`Fotografía de ${name}`} loading={large || eager ? 'eager' : 'lazy'}
      onError={() => setFailed(true)} />;
  }
  return <div className="room-illustration" role="img" aria-label={`Imagen ilustrativa de ${name}`}>
    <DoorOpen size={large ? 110 : eager ? 70 : 62} strokeWidth={1} />
  </div>;
}

// Retrying on connectivity or URL changes also recovers from an uncached image.
export default function RoomArtwork({ room, online, large = false, eager = false }) {
  const source = roomPhotoSource(room.photoUrl, online);
  return <Artwork key={`${source || ''}:${online}`} source={source} name={room.name}
    large={large} eager={eager} />;
}
