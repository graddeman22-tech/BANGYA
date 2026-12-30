import React from 'react';
import { AlertCircle, MapPinOff, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function KitchenCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-warm animate-pulse">
      <div className="aspect-[4/3] w-full bg-sand" />
      <div className="space-y-3 p-5">
        <div className="h-5 w-3/4 rounded-md bg-sand" />
        <div className="h-4 w-full rounded-md bg-sand/70" />
        <div className="flex gap-2">
          <div className="h-6 w-20 rounded-full bg-sand" />
          <div className="h-6 w-24 rounded-full bg-sand" />
        </div>
        <div className="h-px w-full bg-line" />
        <div className="flex justify-between">
          <div className="h-6 w-24 rounded-md bg-sand" />
          <div className="h-9 w-28 rounded-xl bg-sand" />
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-surface/80 px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sand text-brand-700">
        {icon ?? <MapPinOff className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="font-display text-xl font-semibold text-ink">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-3xl border border-red-200 bg-red-50/70 px-6 py-12 text-center"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-red-700">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-lg font-semibold text-red-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-red-800">{message}</p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          className="mt-5 border-red-200 text-red-800 hover:bg-red-100"
          leftIcon={<RefreshCw className="h-4 w-4" />}
          onClick={onRetry}
        >
          Try again
        </Button>
      )}
    </div>
  );
}
