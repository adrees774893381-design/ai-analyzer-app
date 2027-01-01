import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Header, IconButton, T } from '@/components/ui';
import { useAssistant } from '@/contexts/AssistantContext';
import { useColors } from '@/hooks/useColors';

export default function HistoryScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { conversations, openChat, deleteChat, busy } = useAssistant();
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Header title="السجل" back />
      <FlatList
        data={conversations} keyExtractor={(i) => i.id}
        contentContainerStyle={[styles.list, { paddingBottom: (Platform.OS === 'web' ? 34 : insets.bottom) + 16 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather name="message-circle" size={36} color={c.mutedForeground} />
            <T muted>لا توجد محادثات بعد.</T>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.row}>
              <Pressable style={styles.flex} disabled={busy} onPress={() => { openChat(item.id); router.back(); }}>
                <T weight="medium" numberOfLines={1}>{item.title}</T>
                <T muted style={styles.small}>{new Date(item.updatedAt).toLocaleString('ar')}</T>
              </Pressable>
              <IconButton icon="trash-2" label="حذف المحادثة" color={c.destructive} disabled={busy} onPress={() => setConfirming(item.id)} />
            </View>
            {confirming === item.id ? (
              <View style={styles.row}>
                <View style={styles.flex}><Button title="حذف نهائيًا" variant="danger" onPress={() => { deleteChat(item.id); setConfirming(null); }} /></View>
                <View style={styles.flex}><Button title="إلغاء" variant="secondary" onPress={() => setConfirming(null)} /></View>
              </View>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 14, gap: 10 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 80 },
  card: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 10 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  small: { fontSize: 12, lineHeight: 20 },
});
