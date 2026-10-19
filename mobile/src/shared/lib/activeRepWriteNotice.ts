type AlertButton = { text: string; style?: 'cancel'; onPress?: () => void };

export function presentActiveRepWriteFailure({
  isWeb,
  confirm,
  alert,
  onRetry,
  onLater,
}: {
  isWeb: boolean;
  confirm?: (message: string) => boolean;
  alert: (title: string, message: string, buttons: AlertButton[]) => void;
  onRetry: () => void;
  onLater: () => void;
}): void {
  const title = 'Rep changes not saved';
  const message = 'Tempo could not save or clear this rep after several tries. Keep Tempo open and retry.';

  if (isWeb && confirm) {
    if (confirm(`${message}\n\nRetry now?`)) onRetry();
    else onLater();
    return;
  }

  alert(title, message, [
    { text: 'Later', style: 'cancel', onPress: onLater },
    { text: 'Retry', onPress: onRetry },
  ]);
}
