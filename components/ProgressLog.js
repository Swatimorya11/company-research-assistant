export default function ProgressLog({ lines, active }) {
  return (
    <div className="term-log">
      {lines.map((line, i) => (
        <div key={i} className={`line ${line.type === 'error' ? 'error' : ''}`}>
          {line.message}
        </div>
      ))}
      {active && <span className="cursor" />}
    </div>
  );
}
