"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

export default class ClientErrorBoundary extends Component<
  { children: ReactNode; label?: string },
  { failed: boolean; message: string }
> {
  state = { failed: false, message: "" };

  static getDerivedStateFromError(error: Error) {
    return { failed: true, message: error?.message ?? "" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("둘둘 화면 오류", this.props.label, error, info.componentStack);
    void fetch("/api/client-errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: this.props.label, message: error?.message, stack: info.componentStack }),
    }).catch(() => undefined);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="recover-card" role="alert">
        <strong>이 부분을 잠시 불러오지 못했어요.</strong>
        <p>다른 기능은 그대로 사용할 수 있어요.</p>
        {this.state.message && <small className="error-code">오류: {this.state.message}</small>}
        <button onClick={() => window.location.reload()}>안전하게 다시 열기</button>
      </section>
    );
  }
}
