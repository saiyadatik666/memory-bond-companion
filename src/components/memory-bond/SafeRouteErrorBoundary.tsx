import { Component, type ReactNode, type ErrorInfo } from "react";
import { RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MemoryBondLogo } from "./MemoryBondLogo";

interface ErrorBoundaryProps {
  children: ReactNode;
  onGoHome?: () => void;
  lang?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

export class SafeRouteErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[MemoryBond Route Error]", error, errorInfo);
  }

  override render() {
    if (this.state.hasError) {
      const isHi = this.props.lang === "hi";
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="min-h-[60vh] flex items-center justify-center bg-background p-6"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-border bg-card p-8 text-center shadow-lg space-y-4">
            <div className="flex justify-center pb-1">
              <MemoryBondLogo variant="stacked" size="md" />
            </div>
            <h2 className="text-xl font-black text-foreground">
              {isHi ? "यह पेज अभी खुल नहीं पाया" : "This screen couldn't load right now"}
            </h2>
            <p className="text-sm text-muted-foreground font-medium">
              {isHi
                ? "घबराएं नहीं, आपका डेटा सुरक्षित है। नीचे 'पुनः प्रयास करें' दबाएँ या होम पर लौटें।"
                : "Don't worry — your saved data is safe. Tap Retry below or return Home."}
            </p>
            {this.state.error && (
              <p className="p-2.5 rounded-xl bg-destructive/10 text-destructive text-xs font-mono break-all text-left">
                {this.state.error.message}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                onClick={() => this.setState({ hasError: false, error: undefined })}
                className="flex-1 min-h-12 rounded-2xl font-black gap-2 text-sm shadow-sm bg-primary hover:bg-primary/90 text-white cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {isHi ? "पुनः प्रयास करें" : "Retry"}
              </Button>
              {this.props.onGoHome && (
                <Button
                  variant="outline"
                  onClick={() => {
                    this.setState({ hasError: false, error: undefined });
                    this.props.onGoHome?.();
                  }}
                  className="flex-1 min-h-12 rounded-2xl font-bold gap-2 text-sm cursor-pointer"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  {isHi ? "होम" : "Go Home"}
                </Button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                if (typeof window !== "undefined") window.location.reload();
              }}
              className="text-xs font-bold text-muted-foreground hover:text-foreground underline cursor-pointer pt-1"
            >
              {isHi ? "पूरा ऐप रीलोड करें" : "Reload full application"}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function RouteLoadingFallback({ label }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-10 space-y-4"
    >
      <div className="h-24 rounded-3xl bg-secondary/60 animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-3xl bg-secondary/50 animate-pulse" />
        <div className="h-44 rounded-3xl bg-secondary/50 animate-pulse" />
      </div>
      <p className="text-center text-sm font-bold text-muted-foreground">
        {label || "Loading…"}
      </p>
    </div>
  );
}
