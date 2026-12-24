import { useState } from 'react';
import { User } from 'lucide-react';
import type { ICharacterHeader } from '../../entities/types';
import { usePortrait } from '../portraits/usePortrait';

interface CharacterAvatarProps {
  characterId?: string;
  portraitUrl?: string;
  portraitFit?: ICharacterHeader['portraitFit'];
  name: string;
  variant: 'list' | 'card' | 'poster' | 'mosaic';
}

const ICON_SIZE: Record<CharacterAvatarProps['variant'], number> = {
  list: 16,
  card: 24,
  poster: 38,
  mosaic: 12,
};

/** Read-only thumbnail used inside the Character Roster Modal (never inside the MenuBar badge). */
export function CharacterAvatar({
  characterId,
  portraitUrl,
  portraitFit,
  name,
  variant,
}: CharacterAvatarProps) {
  const portrait = usePortrait(characterId, portraitUrl);
  const [failedSrc, setFailedSrc] = useState('');
  const src = portrait.thumbnail;
  const visible = Boolean(src && failedSrc !== src);
  const objectFit = portraitFit ?? 'cover';

  return (
    <span className={`roster-avatar roster-avatar--${variant}`} aria-hidden="true">
      {visible ? (
        <img
          src={src}
          alt={name}
          draggable={false}
          referrerPolicy="no-referrer"
          style={{ objectFit, objectPosition: 'center' }}
          onError={() => setFailedSrc(src ?? '')}
        />
      ) : (
        <User size={ICON_SIZE[variant]} />
      )}
    </span>
  );
}
