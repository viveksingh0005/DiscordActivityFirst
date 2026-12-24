const TimeBar = ({ left, total, className = "" }) => (
  <div className={`h-1.5 overflow-hidden rounded-full bg-line ${className}`} aria-hidden="true">
    <div
      className="h-full origin-left rounded-full bg-hot transition-transform duration-100 ease-linear"
      style={{ transform: `scaleX(${total ? Math.min(1, left / total) : 0})` }}
    />
  </div>
);

export default TimeBar;
