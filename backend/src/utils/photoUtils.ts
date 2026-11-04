export const resolveProviderPhotoUrl = (p: any): string | null => {
  if (!p) return null;
  if (p.photo && typeof p.photo === 'string' && p.photo.trim()) {
    return p.photo.trim();
  }
  const doc = p.profilePhotoDocId || p.selfieDocId;
  if (doc) {
    const id = typeof doc === 'object' && doc._id ? doc._id.toString() : doc.toString();
    if (id && id.trim()) {
      return `/api/v1/documents/profile-photo/${id.trim()}`;
    }
  }
  return null;
};
