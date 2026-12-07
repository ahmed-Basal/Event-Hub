import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr';
import { useAuth } from '@clerk/clerk-expo';
import { Send, Wifi, WifiOff } from 'lucide-react-native';
import { formatDistanceToNow } from 'date-fns';
import { HUB_URL } from '@/store/api/baseApi';
import {
  useCreateCommentTicketMutation,
  useGetActivityCommentsQuery,
  usePostActivityCommentMutation,
} from '@/store/api/endpoints/commentsApi';
import type { CommentDto } from '@/store/api/types';
import { colors } from '@/theme/tokens';

interface LiveQaChatProps {
  activityId: string;
}

export function LiveQaChat({ activityId }: LiveQaChatProps) {
  const { isSignedIn } = useAuth();
  const { data: initialResp, isLoading } = useGetActivityCommentsQuery(activityId);
  const [createTicket] = useCreateCommentTicketMutation();
  const [postCommentRest, { isLoading: isPostingRest }] = usePostActivityCommentMutation();

  const [messages, setMessages] = useState<CommentDto[]>([]);
  const [draft, setDraft] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connectionRef = useRef<HubConnection | null>(null);

  useEffect(() => {
    if (initialResp?.data) {
      setMessages(initialResp.data);
    }
  }, [initialResp?.data]);

  useEffect(() => {
    if (!isSignedIn) return;
    let active = true;

    (async () => {
      try {
        const ticketResp = await createTicket().unwrap();
        const ticket = ticketResp.data?.ticket;
        if (!ticket || !active) return;

        const conn = new HubConnectionBuilder()
          .withUrl(
            `${HUB_URL}?activityId=${encodeURIComponent(activityId)}&ticket=${encodeURIComponent(ticket)}`
          )
          .withAutomaticReconnect()
          .configureLogging(LogLevel.Warning)
          .build();

        conn.on('LoadComments', (loaded: CommentDto[]) => {
          if (active && Array.isArray(loaded)) {
            setMessages(loaded);
          }
        });

        conn.on('ReceiveComment', (incoming: CommentDto) => {
          if (!active) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });
        });

        conn.onreconnecting(() => {
          if (active) setLiveConnected(false);
        });
        conn.onreconnected(() => {
          if (active) setLiveConnected(true);
        });
        conn.onclose(() => {
          if (active) setLiveConnected(false);
        });

        await conn.start();
        if (active) {
          connectionRef.current = conn;
          setLiveConnected(true);
        } else {
          await conn.stop();
        }
      } catch {
        if (active) setLiveConnected(false);
      }
    })();

    return () => {
      active = false;
      const conn = connectionRef.current;
      connectionRef.current = null;
      if (conn) {
        void conn.stop();
      }
    };
  }, [activityId, isSignedIn, createTicket]);

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending || isPostingRest) return;
    setError(null);
    setSending(true);

    try {
      const conn = connectionRef.current;
      if (conn && conn.state === HubConnectionState.Connected) {
        await conn.invoke('SendComment', { activityId, body: trimmed });
        setDraft('');
      } else {
        const resp = await postCommentRest({ activityId, body: trimmed }).unwrap();
        if (resp.data) {
          setMessages((prev) => (prev.some((m) => m.id === resp.data.id) ? prev : [resp.data, ...prev]));
        }
        setDraft('');
      }
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ??
        (err instanceof Error ? err.message : 'Failed to post message.');
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={110}
      className="flex-1"
    >
      <View className="mb-3 flex-row items-center justify-between px-4 pt-2">
        <Text className="text-xs font-semibold text-muted">
          Live Event Q&amp;A ({messages.length})
        </Text>
        <View className="flex-row items-center gap-1.5">
          {liveConnected ? (
            <>
              <Wifi size={13} color={colors.success} />
              <Text className="text-[11px] font-semibold text-success">SignalR Live</Text>
            </>
          ) : (
            <>
              <WifiOff size={13} color={colors.textDim} />
              <Text className="text-[11px] text-dim">REST Fallback</Text>
            </>
          )}
        </View>
      </View>

      {error ? (
        <View className="mx-4 mb-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2">
          <Text className="text-xs text-danger">{error}</Text>
        </View>
      ) : null}

      {isLoading ? (
        <View className="flex-1 items-center justify-center py-12">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
          renderItem={({ item }) => (
            <View className="mb-2.5 rounded-2xl border border-white/10 bg-surface p-3.5">
              <View className="mb-1 flex-row items-center justify-between">
                <Text className="text-xs font-bold text-primary">{item.displayName}</Text>
                <Text className="text-[11px] text-dim">
                  {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                </Text>
              </View>
              <Text className="text-sm leading-5 text-white">{item.body}</Text>
            </View>
          )}
          ListEmptyComponent={
            <View className="items-center py-12">
              <Text className="text-sm font-semibold text-white">No questions yet</Text>
              <Text className="mt-1 text-xs text-muted">
                Ask the speaker or start a discussion with attendees.
              </Text>
            </View>
          }
        />
      )}

      {isSignedIn ? (
        <View className="flex-row items-center gap-2 border-t border-white/10 bg-surface px-4 py-3">
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask a question..."
            placeholderTextColor={colors.textDim}
            maxLength={2000}
            className="flex-1 rounded-xl border border-white/10 bg-bg px-3.5 py-2.5 text-sm text-white"
          />
          <Pressable
            onPress={handleSend}
            disabled={!draft.trim() || sending || isPostingRest}
            className="h-11 w-11 items-center justify-center rounded-xl bg-primary disabled:opacity-40"
          >
            {sending || isPostingRest ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Send size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      ) : (
        <View className="border-t border-white/10 bg-surface px-4 py-3">
          <Text className="text-center text-xs text-muted">Sign in to participate in Live Q&amp;A.</Text>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
