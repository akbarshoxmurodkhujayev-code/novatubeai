import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("NovaTube render failed", { type: error.name });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-loading" role="alert">
        <h1>Sahifa ochilmadi</h1>
        <p>Sahifani yangilab qayta urinib ko‘ring.</p>
        <button className="btn ghost" onClick={() => window.location.reload()}>Sahifani yangilash</button>
        <a href="/">Bosh sahifa</a>
      </div>
    );
  }
}
