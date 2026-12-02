export interface ImagePrivacyStripResult {
  buffer: Buffer;
  metadataStripped: boolean;
  hadExifOrGps: boolean;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_STRIPPED_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripJpegMetadata(buffer: Buffer): ImagePrivacyStripResult {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return { buffer, metadataStripped: false, hadExifOrGps: false };
  }

  try {
    const chunks: Buffer[] = [buffer.subarray(0, 2)];
    let pos = 2;
    let metadataStripped = false;
    let hadExifOrGps = false;

    while (pos < buffer.length) {
      if (buffer[pos] !== 0xff) {
        return { buffer, metadataStripped: false, hadExifOrGps: false };
      }

      let markerPos = pos + 1;
      while (markerPos < buffer.length && buffer[markerPos] === 0xff) {
        markerPos++;
      }
      if (markerPos >= buffer.length) {
        return { buffer, metadataStripped: false, hadExifOrGps: false };
      }

      const marker = buffer[markerPos];
      const segStart = markerPos - 1;

      if (marker === 0xd9) {
        chunks.push(buffer.subarray(segStart, markerPos + 1));
        break;
      }

      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        chunks.push(buffer.subarray(segStart, markerPos + 1));
        pos = markerPos + 1;
        continue;
      }

      if (marker === 0xda) {
        chunks.push(buffer.subarray(segStart));
        break;
      }

      if (markerPos + 2 >= buffer.length) {
        return { buffer, metadataStripped: false, hadExifOrGps: false };
      }

      const segLen = buffer.readUInt16BE(markerPos + 1);
      const nextPos = markerPos + 1 + segLen;
      if (segLen < 2 || nextPos > buffer.length) {
        return { buffer, metadataStripped: false, hadExifOrGps: false };
      }

      const segment = buffer.subarray(segStart, nextPos);
      const payload = buffer.subarray(markerPos + 3, nextPos);

      const isApp1 = marker === 0xe1;
      const isApp2Icc =
        marker === 0xe2 && payload.subarray(0, 12).toString('ascii') === 'ICC_PROFILE\0';
      const isApp14Adobe =
        marker === 0xee && payload.subarray(0, 5).toString('ascii') === 'Adobe';
      const isOtherApp = marker >= 0xe2 && marker <= 0xef && !isApp2Icc && !isApp14Adobe;
      const isComment = marker === 0xfe;

      if (isApp1 || isOtherApp || isComment) {
        metadataStripped = true;
        if (isApp1) {
          const textSample = payload.subarray(0, Math.min(payload.length, 512)).toString('latin1');
          if (
            textSample.includes('Exif\0\0') ||
            textSample.includes('http://ns.adobe.com/xap') ||
            /\bGPS\b/i.test(textSample)
          ) {
            hadExifOrGps = true;
          }
        }
      } else {
        chunks.push(segment);
      }

      pos = nextPos;
    }

    if (!metadataStripped) {
      return { buffer, metadataStripped: false, hadExifOrGps: false };
    }

    return {
      buffer: Buffer.concat(chunks),
      metadataStripped: true,
      hadExifOrGps,
    };
  } catch {
    return { buffer, metadataStripped: false, hadExifOrGps: false };
  }
}

function stripPngMetadata(buffer: Buffer): ImagePrivacyStripResult {
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { buffer, metadataStripped: false, hadExifOrGps: false };
  }

  try {
    const chunks: Buffer[] = [buffer.subarray(0, 8)];
    let pos = 8;
    let metadataStripped = false;
    let hadExifOrGps = false;

    while (pos + 12 <= buffer.length) {
      const dataLen = buffer.readUInt32BE(pos);
      const chunkTotalLen = 12 + dataLen;
      if (dataLen > 0x7fffffff || pos + chunkTotalLen > buffer.length) {
        return { buffer, metadataStripped: false, hadExifOrGps: false };
      }

      const chunkType = buffer.subarray(pos + 4, pos + 8).toString('ascii');
      const chunkSlice = buffer.subarray(pos, pos + chunkTotalLen);

      if (PNG_STRIPPED_CHUNKS.has(chunkType)) {
        metadataStripped = true;
        if (chunkType === 'eXIf') {
          hadExifOrGps = true;
        } else {
          const sample = buffer
            .subarray(pos + 8, pos + 8 + Math.min(dataLen, 512))
            .toString('latin1')
            .toLowerCase();
          if (/(?:exif|gps|latitude|longitude|location)/i.test(sample)) {
            hadExifOrGps = true;
          }
        }
      } else {
        chunks.push(chunkSlice);
      }

      pos += chunkTotalLen;
      if (chunkType === 'IEND') {
        break;
      }
    }

    if (!metadataStripped) {
      return { buffer, metadataStripped: false, hadExifOrGps: false };
    }

    return {
      buffer: Buffer.concat(chunks),
      metadataStripped: true,
      hadExifOrGps,
    };
  } catch {
    return { buffer, metadataStripped: false, hadExifOrGps: false };
  }
}

/**
 * Strips EXIF/GPS/XMP/text metadata from uploaded JPEG and PNG buffers
 * prior to persistent storage to protect submitter and victim privacy (UU PDP No. 27 Tahun 2022).
 */
export function stripImageMetadataForPrivacy(
  buffer: Buffer,
  mimeType: string
): ImagePrivacyStripResult {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { buffer, metadataStripped: false, hadExifOrGps: false };
  }

  if (mimeType === 'image/jpeg') {
    return stripJpegMetadata(buffer);
  }
  if (mimeType === 'image/png') {
    return stripPngMetadata(buffer);
  }

  return { buffer, metadataStripped: false, hadExifOrGps: false };
}
