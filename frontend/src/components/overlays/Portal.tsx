import { Fragment, createContext, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Dimensions, Platform, StyleSheet, View } from 'react-native';

type Api = { mount: (key: string, node: ReactNode) => void; unmount: (key: string) => void };
const PortalContext = createContext<Api | null>(null);

/**
 * Renders overlays (sheets) inside the app's own root view, above every screen and the tab bar.
 * Android won't let a translucent Modal window cover the navigation area on some devices, which
 * left the screen behind showing through under every sheet; an in-tree layer has no such limit.
 */
export function PortalProvider({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<Record<string, ReactNode>>({});
  const api = useMemo<Api>(
    () => ({
      mount: (key, node) => setNodes((n) => ({ ...n, [key]: node })),
      unmount: (key) =>
        setNodes((n) => {
          const next = { ...n };
          delete next[key];
          return next;
        }),
    }),
    [],
  );

  const screenH = Dimensions.get('screen').height;
  const windowH = Dimensions.get('window').height;
  const extraBottom = Platform.OS === 'android' ? Math.max(0, screenH - windowH) : 0;

  return (
    <PortalContext.Provider value={api}>
      {children}
      {/* The React root can be shorter than the screen (it stops above Android's navigation
          area while native screens draw edge-to-edge), so size the layer to the physical screen. */}
      <View
        pointerEvents="box-none"
        style={[styles.layer, { top: 0, left: 0, right: 0, bottom: -extraBottom }]}
      >
        {Object.entries(nodes).map(([key, node]) => (
          <Fragment key={key}>{node}</Fragment>
        ))}
      </View>
    </PortalContext.Provider>
  );
}

const styles = StyleSheet.create({ layer: { position: 'absolute' } });

/** Mounts its children in the nearest PortalProvider's overlay layer. */
export function Portal({ children }: { children: ReactNode }) {
  const api = useContext(PortalContext);
  const key = useId();
  useEffect(() => {
    api?.mount(key, children);
  }, [api, key, children]);
  useEffect(() => () => api?.unmount(key), [api, key]);
  return null;
}
