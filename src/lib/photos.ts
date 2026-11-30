import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { compressImage } from './image';

const BUCKET = 'visit-photos';

/** Private photo paths → short-lived links (1 hour), fetched in one request. */
export function usePhotoUrls(paths: string[]): Record<string, string> {
  const key = paths.join('|');
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const list = key ? key.split('|') : [];
    if (!list.length) {
      setUrls({});
      return;
    }
    let alive = true;
    void supabase.storage
      .from(BUCKET)
      .createSignedUrls(list, 3600)
      .then(({ data }) => {
        if (!alive || !data) return;
        const map: Record<string, string> = {};
        for (const d of data) if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
        setUrls(map);
      });
    return () => {
      alive = false;
    };
  }, [key]);
  return urls;
}

/** Shrinks and uploads photos under the signed-in person's folder; returns their paths. */
export async function uploadPhotos(userId: string, blobs: Blob[]): Promise<string[]> {
  const paths: string[] = [];
  for (const blob of blobs) {
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    paths.push(path);
  }
  return paths;
}

export { compressImage };
