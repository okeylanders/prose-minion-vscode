/**
 * ModelSelector component - Presentation layer
 * Provides a compact browser trigger for choosing the AI model for a feature scope
 */

import * as React from 'react';
import { ModelScope, ModelOption } from '@shared/types';
import { Icon } from '@components/shared/Icon';
import { ModelBrowserModal, type ModelBrowserFollow } from '@components/shared/ModelBrowserModal';

import type { ModelBrowserRunControls } from './ModelBrowserOptions';

interface ModelSelectorProps {
  scope: ModelScope;
  options: ModelOption[];
  value?: string;
  onChange: (scope: ModelScope, modelId: string) => void;
  onOpenBrowser?: () => void;
  onBrowserOpenChange?: (open: boolean) => void;
  label: string;
  helperText?: string;
  disabled?: boolean;
  /** A chip can describe the model it displays independently of the checked browser choice. */
  trigger?: { modelLabel: string; detail?: string; leadingIcon?: React.ReactNode; badge?: React.ReactNode };
  browserNotice?: string;
  runControls?: ModelBrowserRunControls;
  /**
   * A following scope's way back to no model of its own (Lightbox Slice 4L).
   * While it follows, the trigger names the choice ("Same as Workshop (…)")
   * and the browser checks that choice, not the model it resolves to.
   */
  follow?: ModelBrowserFollow;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  scope,
  options,
  value,
  onChange,
  onOpenBrowser,
  onBrowserOpenChange,
  label,
  helperText,
  disabled = false,
  trigger,
  browserNotice,
  runControls,
  follow
}) => {
  const [browserOpen, setBrowserOpen] = React.useState(false);

  const selectedValue = value ?? (options.length > 0 ? options[0].id : '');
  const selectedOption = options.find(option => option.id === selectedValue);
  const selectedLabel = follow?.following ? follow.label : selectedOption?.label ?? selectedValue ?? 'Choose a model';
  const triggerLabel = trigger?.modelLabel ?? selectedLabel;
  const accessibleLabel = `Browse ${label.toLowerCase()} options. Current model: ${triggerLabel}${trigger?.detail ?? ''}`;

  const openBrowser = () => {
    onOpenBrowser?.();
    setBrowserOpen(true);
    onBrowserOpenChange?.(true);
  };

  const closeBrowser = () => {
    setBrowserOpen(false);
    onBrowserOpenChange?.(false);
  };

  return (
    <div className="model-selector">
      <label className="model-selector-label">
        {label}
      </label>
      <button
        type="button"
        className="model-selector-trigger"
        onClick={openBrowser}
        disabled={disabled || options.length === 0}
        aria-label={accessibleLabel}
        // Whole on hover: a header chip truncates a long choice ("Same as Workshop (…)").
        title={accessibleLabel}
      >
        {trigger?.leadingIcon}
        <span className="model-selector-current">{triggerLabel}</span>
        {trigger?.badge}
        <Icon name="chevDown" size={15} />
      </button>
      {helperText && (
        <p className="model-selector-helper">{helperText}</p>
      )}
      <ModelBrowserModal
        open={browserOpen}
        scope={scope}
        options={options}
        value={selectedValue}
        label={label}
        onClose={closeBrowser}
        onSelect={onChange}
        follow={follow}
        notice={browserNotice}
        runControls={runControls}
      />
    </div>
  );
};
