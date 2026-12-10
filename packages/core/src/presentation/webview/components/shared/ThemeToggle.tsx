import * as React from 'react';

interface ThemeToggleProps {
  /** true = follow the active VS Code theme; false = pinned warm-dark */
  following: boolean;
  onChange: (following: boolean) => void;
}

/**
 * The palette toggle (`proseMinion.ui.theme`): in the sidebar, just below the
 * balance pill; in each full tab, among its header actions (#80). On (the
 * default) follows the user's active VS Code color theme via
 * [data-pm-theme="follow"]; off pins Prose Minion's warm-dark brand palette.
 * Every surface's toggle writes the same setting. A compact thumb switch that
 * goes coral when following.
 */
export const ThemeToggle = React.memo<ThemeToggleProps>(({ following, onChange }) => {
  return (
    <div className="pm-theme-toggle">
      <span className="pm-theme-toggle-label">
        {following ? 'Editor theme' : 'Warm dark'}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={following}
        aria-label="Follow VS Code theme"
        title={
          following
            ? 'Following your VS Code theme — click to pin the warm-dark palette'
            : 'Pinned warm-dark palette — click to follow your VS Code theme'
        }
        className="pm-theme-switch"
        onClick={() => onChange(!following)}
      >
        <span className="pm-theme-thumb" />
      </button>
    </div>
  );
});

ThemeToggle.displayName = 'ThemeToggle';
