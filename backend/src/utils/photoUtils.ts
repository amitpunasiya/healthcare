export const resolveProviderPhotoUrl = (p: any): string | null => {
  if (!p) return null;
  if (p.photo && typeof p.photo === 'string' && p.photo.trim()) {
    return p.photo.trim();
  }
  if (p.ownerPhoto && typeof p.ownerPhoto === 'string' && p.ownerPhoto.trim()) {
    return p.ownerPhoto.trim();
  }
  const doc = p.profilePhotoDocId || p.ownerPhotoDocId || p.selfieDocId || p.photoDocId;
  if (doc) {
    const id = typeof doc === 'object' && doc._id ? doc._id.toString() : doc.toString();
    if (id && id.trim()) {
      return `/api/v1/documents/profile-photo/${id.trim()}`;
    }
  }
  return null;
};

export const resolveLabOwnerPhotoUrl = (lab: any): string | null => {
  if (!lab) return null;
  if (lab.ownerPhoto && typeof lab.ownerPhoto === 'string' && lab.ownerPhoto.trim()) {
    return lab.ownerPhoto.trim();
  }
  if (lab.ownerPhotoDocId) {
    const id = typeof lab.ownerPhotoDocId === 'object' && lab.ownerPhotoDocId._id
      ? lab.ownerPhotoDocId._id.toString()
      : lab.ownerPhotoDocId.toString();
    if (id && id.trim()) {
      return `/api/v1/documents/profile-photo/${id.trim()}`;
    }
  }
  if (Array.isArray(lab.photos) && lab.photos.length > 0 && typeof lab.photos[0] === 'string' && lab.photos[0].trim()) {
    return lab.photos[0].trim();
  }
  return null;
};
