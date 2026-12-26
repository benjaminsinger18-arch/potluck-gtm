import { Component, type ReactNode } from "react";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";

/** Shown when a screen can't load, most often because Potluck was updated while this tab was open. Your data is saved. */
export class Broken extends Component<{ children: ReactNode }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override render() {
    if (!this.state.bad) return this.props.children;
    return (
      <div role="alert" className="mx-auto grid max-w-sm place-items-center gap-4 py-24 text-center">
        <p className="font-display text-2xl font-bold">Reload to go on.</p>
        <p className="text-mute">Potluck may have been updated. Your data is saved.</p>
        <ShimmerButton onClick={() => location.reload()}>Reload</ShimmerButton>
      </div>
    );
  }
}
