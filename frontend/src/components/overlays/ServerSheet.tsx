import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Button, Text, TextButton } from '@/components';
import { API_URL } from '@/config';
import { getApiUrl, isApiUrlOverridden, normalizeServerUrl, setApiUrl } from '@/lib/apiUrl';
import { colors, fonts, inputReset, layout, radius, space, type } from '@/theme';
import { BottomSheet } from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSaved: (url: string) => void;
};

/** Profile → Server: points the app at another SolUPI backend. Saves only after that server's /health answers ok. */
export function ServerSheet({ visible, onClose, onSaved }: Props) {
  const [value, setValue] = useState(getApiUrl());
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Reset on close (as HelpSheet does), so the next open shows the saved address.
  const handleClose = () => {
    setValue(getApiUrl());
    setError(null);
    onClose();
  };

  const save = async () => {
    const url = normalizeServerUrl(value);
    if (!url) {
      setError('Enter a full address, like https://name.trycloudflare.com');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const res = await fetch(`${url}/health`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error('unhealthy');
      await setApiUrl(url === API_URL ? null : url);
      onSaved(url);
      handleClose();
    } catch {
      setError('That server didn’t answer. Check the address and that it’s running.');
    } finally {
      setChecking(false);
    }
  };

  const reset = async () => {
    await setApiUrl(null);
    onSaved(API_URL);
    handleClose();
  };

  return (
    <BottomSheet visible={visible} onClose={handleClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="title">Server</Text>
          <Text variant="body" color={colors.text.secondary}>
            The SolUPI backend this app talks to. It’s checked before it’s saved.
          </Text>
        </View>

        <View style={styles.group}>
          <View style={[styles.field, error ? styles.fieldError : null]}>
            <TextInput
              value={value}
              onChangeText={setValue}
              placeholder="https://name.trycloudflare.com"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              onSubmitEditing={() => void save()}
              accessibilityLabel="Server address"
              style={styles.input}
            />
          </View>
          {error ? <Text variant="caption" color={colors.status.error.fg}>{error}</Text> : null}
        </View>

        <Button label={checking ? 'Checking…' : 'Save'} onPress={() => { if (!checking) void save(); }} />
        {isApiUrlOverridden() && (
          <View style={styles.reset}>
            <TextButton label="Use the built-in server" onPress={() => void reset()} />
          </View>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingBottom: space.xs },
  header: { gap: space.xs },
  group: { gap: space.xs },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.buttonHeight + 4,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  fieldError: { borderColor: colors.status.error.fg },
  input: { flex: 1, minWidth: 0, ...type.body, fontFamily: fonts.regular, color: colors.text.primary, paddingVertical: space.sm, ...inputReset },
  reset: { alignItems: 'center' },
});
