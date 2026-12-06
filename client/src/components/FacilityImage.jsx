import { API_URL } from '../api';
import FacilityArt from './FacilityArt';

// shows the first uploaded photo, or a drawn picture of the sport when there is none
function FacilityImage({ facility, index = 0, className = '', showIcon = true }) {
  const photos = facility.photos || [];
  const photo = photos[index];
  if (photo) {
    return (
      <img
        src={API_URL + photo.url}
        alt={facility.name}
        className={className}
        loading="lazy"
      />
    );
  }
  return <FacilityArt sports={facility.sports} seed={facility.id} className={className} showIcon={showIcon} />;
}

export default FacilityImage;
