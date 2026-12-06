// shows a rating as stars, for example 4 gives ★★★★☆
function Stars({ value }) {
  const full = Math.round(value);
  return (
    <span className="text-yellow-500" aria-label={value + ' out of 5'}>
      {'★'.repeat(full)}
      {'☆'.repeat(5 - full)}
    </span>
  );
}

export default Stars;