export default function Loader({ text = "Yuklanmoqda..." }) {
  return (
    <div className="app-loading">
      <div className="loading-spinner"></div>
      <p>{text}</p>
    </div>
  );
}
