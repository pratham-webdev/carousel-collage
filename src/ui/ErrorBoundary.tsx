import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** Changing this (the address) clears the error, so leaving a broken page works. */
  resetKey: string;
};

/** Shows a message in place of a page that crashed; without it React removes the whole app. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page crashed", error, info.componentStack);
  }

  override componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="editor-error" role="alert">
        <p>This page stopped working. Your saved projects are still on this device.</p>
        <div className="row">
          <button className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
          <button className="btn" onClick={() => { location.hash = "/"; }}>Back to home</button>
        </div>
      </main>
    );
  }
}
