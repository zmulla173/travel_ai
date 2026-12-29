import React from 'react';
import { ExternalLink } from 'lucide-react';
import { Destination } from '../../types/destination';

interface PhotoCreditProps {
  destination: Pick<
    Destination,
    'imageUrl' | 'imageCredits' | 'imageAuthor' | 'imageLicense' | 'imageLicenseUrl' | 'imageSourcePage' | 'imageProvider'
  >;
  variant?: 'overlay' | 'subtle';
}

const SAFE_HTTPS_PATTERN = /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/;

function safeHref(url: string | undefined): string {
  const trimmed = (url || '').trim();
  return trimmed && SAFE_HTTPS_PATTERN.test(trimmed) ? trimmed : '';
}

function providerLabel(provider: Destination['imageProvider']): string {
  if (provider === 'wikimedia') return 'Wikimedia Commons';
  if (provider === 'pixabay') return 'Pixabay';
  if (provider === 'unsplash') return 'Unsplash';
  return '';
}

export function PhotoCredit({ destination, variant = 'subtle' }: PhotoCreditProps) {
  if (!destination.imageUrl) return null;

  const author = (destination.imageAuthor || '').trim();
  const license = (destination.imageLicense || '').trim();
  const licenseUrl = safeHref(destination.imageLicenseUrl);
  const sourcePage = safeHref(destination.imageSourcePage);
  const provider = providerLabel(destination.imageProvider);
  const fallbackCredits = (destination.imageCredits || '').trim();

  if (!author && !license && !sourcePage && !fallbackCredits) {
    return null;
  }

  const textClass =
    variant === 'overlay'
      ? 'text-[11px] text-white/80 leading-snug'
      : 'text-[10px] text-[#292722]/65 dark:text-[#F6F0E5]/65 leading-snug';
  const linkClass =
    variant === 'overlay'
      ? 'underline decoration-white/50 hover:text-white transition-colors'
      : 'underline decoration-[#8A6D3B]/40 dark:decoration-[#C5A46D]/40 hover:text-[#8A6D3B] dark:hover:text-[#C5A46D] transition-colors';

  const hasStructured = Boolean(author || license || sourcePage || provider);

  return (
    <p className={textClass}>
      <span>Photo: </span>
      {hasStructured ? (
        <>
          {author && <span>{author}</span>}
          {author && (license || provider) && <span> · </span>}
          {license &&
            (licenseUrl ? (
              <a
                href={licenseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {license}
              </a>
            ) : (
              <span>{license}</span>
            ))}
          {license && provider && <span> · </span>}
          {provider &&
            (sourcePage ? (
              <a
                href={sourcePage}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-0.5 ${linkClass}`}
              >
                <span>{provider}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </a>
            ) : (
              <span>{provider}</span>
            ))}
          {!provider && sourcePage && (
            <>
              {(author || license) && <span> · </span>}
              <a
                href={sourcePage}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-0.5 ${linkClass}`}
              >
                <span>Source</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </a>
            </>
          )}
        </>
      ) : (
        <span>{fallbackCredits}</span>
      )}
    </p>
  );
}
