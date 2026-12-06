import { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { authApi, User } from '../auth/authApi';
import { useAppTheme } from '../ThemeProvider';
import { fontFamilies, ThemeColors } from '../theme';
import { LoadingAnimation } from './LoadingAnimation';

type Props = {
  accessToken: string;
  role: User['role'];
  currentUserId: string;
};

export function UserManagement({ accessToken, role, currentUserId }: Props) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const isNarrow = width < 600;
  const styles = createStyles(palette);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [removingUser, setRemovingUser] = useState<User | null>(null);

  useEffect(() => {
    let active = true;
    authApi.listUsers(accessToken)
      .then(({ users: results }) => {
        if (active) setUsers(results);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load users.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  async function createUser() {
    setError(null);
    setNotice(null);
    if (password.length < 12) {
      setError('Use at least 12 characters for the initial password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { user } = await authApi.createUser(accessToken, {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setUsers((current) => [...current, user].sort((a, b) => a.name.localeCompare(b.name)));
      setName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setNotice(`${user.name} has been added as ${user.role}.`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to add this user.');
    } finally {
      setBusy(false);
    }
  }

  function openEditUser(user: User) {
    setEditingUser(user);
    setEditEmail(user.email);
    setEditPassword('');
    setError(null);
    setNotice(null);
  }

  async function saveUser() {
    if (!editingUser) return;
    setError(null);
    setNotice(null);
    if (editPassword.length > 0 && editPassword.length < 12) {
      setError('Use at least 12 characters for the new password.');
      return;
    }
    if (editEmail.trim().toLowerCase() === editingUser.email && !editPassword) {
      setError('Change the email address or enter a new password.');
      return;
    }

    setBusy(true);
    try {
      const updates: { email?: string; password?: string } = {};
      if (editEmail.trim().toLowerCase() !== editingUser.email) updates.email = editEmail.trim();
      if (editPassword) updates.password = editPassword;
      const { user } = await authApi.updateUser(accessToken, editingUser.id, updates);
      setUsers((current) => current.map((item) => item.id === user.id ? user : item));
      setEditingUser(null);
      setEditPassword('');
      setNotice(`${user.name}'s account has been updated.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update this user.');
    } finally {
      setBusy(false);
    }
  }

  async function removeUser() {
    if (!removingUser) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await authApi.deleteUser(accessToken, removingUser.id);
      setUsers((current) => current.filter((user) => user.id !== removingUser.id));
      setNotice(`${removingUser.name}'s account has been removed.`);
      setRemovingUser(null);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Unable to remove this user.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.page}>
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text style={styles.overline}>YOUR WORKSPACE / PEOPLE</Text>
          <Text style={styles.title}>The people behind the stock.</Text>
          <Text style={styles.subtitle}>Keep the right people close to your workspace.</Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.cardTitle}>Team members</Text>
            <Text style={styles.cardSubtitle}>{users.length} account{users.length === 1 ? '' : 's'} in this workspace</Text>
          </View>
          {loading ? <LoadingAnimation size={20} /> : null}
        </View>

        {error && !editingUser && !removingUser ? <Feedback text={error} danger /> : null}
        {notice ? <Feedback text={notice} /> : null}

        {loading ? (
          <View style={styles.loading}>
            <LoadingAnimation label="Loading team members" size={36} />
          </View>
        ) : null}

        {!loading ? users.map((user) => (
          <View key={user.id} style={[styles.userRow, isNarrow && styles.userRowNarrow]}>
            <View style={styles.userIdentity}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{user.name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={styles.userDetails}>
                <Text style={styles.userName}>{user.name}</Text>
                <Text style={styles.userEmail}>{user.email}</Text>
              </View>
            </View>
            <View style={[styles.userControls, isNarrow && styles.userControlsNarrow]}>
              <View style={[styles.roleBadge, user.role === 'superadmin' && styles.superadminBadge]}>
                <Text style={[styles.roleText, user.role === 'superadmin' && styles.superadminText]}>
                  {user.role === 'superadmin' ? 'SUPERADMIN' : 'ADMIN'}
                </Text>
              </View>
              {role === 'superadmin' ? (
                <View style={styles.rowActions}>
                  <RowAction label="Edit" onPress={() => openEditUser(user)} />
                  <RowAction
                    label="Remove"
                    destructive
                    disabled={user.id === currentUserId}
                    accessibilityLabel={user.id === currentUserId ? 'Cannot remove your own account' : undefined}
                    onPress={() => setRemovingUser(user)}
                  />
                </View>
              ) : null}
            </View>
          </View>
        )) : null}

        {!loading && users.length === 0 ? (
          <Text style={styles.emptyText}>No user accounts found.</Text>
        ) : null}
      </View>

      {role === 'superadmin' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Add a team member</Text>
          <Text style={styles.cardSubtitle}>
            Team members receive Admin access to this account&apos;s private inventory.
          </Text>
          <View style={styles.formGrid}>
            <Field label="Full name" value={name} onChangeText={setName} placeholder="e.g. Alex Rivera" />
            <Field label="Email address" value={email} onChangeText={setEmail} placeholder="alex@example.com" autoCapitalize="none" />
            <Field label="Initial password (12+ characters)" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
            <Field label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void createUser()}
            style={({ pressed }) => [styles.submitButton, pressed && styles.submitPressed]}
          >
            {busy ? <LoadingAnimation size={20} /> : <Text style={styles.submitText}>Add user</Text>}
          </Pressable>
        </View>
      ) : (
        <View style={styles.permissionNote}>
          <Text style={styles.permissionIcon}>i</Text>
          <Text style={styles.permissionText}>
            You can view the team, but only a superadmin can add, edit, or remove user accounts.
          </Text>
        </View>
      )}

      <Modal
        animationType="fade"
        onRequestClose={() => {
          setEditingUser(null);
          setRemovingUser(null);
          setError(null);
        }}
        transparent
        visible={Boolean(editingUser || removingUser)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              {editingUser ? (
                <>
                  <Text style={styles.modalTitle}>Edit user account</Text>
                  <Text style={styles.modalSubtitle}>
                    Leave the password blank to keep the current password. If you set a new password or email, the user will need to update their credentials at next sign-in.
                  </Text>
                  <Field label="Email address" value={editEmail} onChangeText={setEditEmail} autoCapitalize="none" />
                  <Field
                    label="New password (optional, 12+ characters)"
                    value={editPassword}
                    onChangeText={setEditPassword}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </>
              ) : removingUser ? (
                <>
                  <Text style={styles.modalTitle}>Remove user account?</Text>
                  <Text style={styles.modalSubtitle}>
                    {`This will permanently remove ${removingUser.name} (${removingUser.email}) and revoke their refresh sessions. This cannot be undone.`}
                  </Text>
                </>
              ) : null}
              {error ? <Feedback text={error} danger /> : null}
              <View style={styles.modalActions}>
                <RowAction
                  label="Cancel"
                  disabled={busy}
                  onPress={() => {
                    setEditingUser(null);
                    setRemovingUser(null);
                    setError(null);
                  }}
                />
                {editingUser ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void saveUser()}
                    style={[styles.submitButton, busy && styles.disabledButton]}
                  >
                    {busy ? <LoadingAnimation size={20} /> : <Text style={styles.submitText}>Save changes</Text>}
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void removeUser()}
                    style={[styles.removeConfirmButton, busy && styles.disabledButton]}
                  >
                    {busy ? <LoadingAnimation size={20} /> : <Text style={styles.submitText}>Remove user</Text>}
                  </Pressable>
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences';
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
        secureTextEntry={secureTextEntry}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

function Feedback({ text, danger = false }: { text: string; danger?: boolean }) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return <Text accessibilityRole="alert" style={[styles.feedback, danger && styles.feedbackDanger]}>{text}</Text>;
}

function RowAction({
  label,
  onPress,
  destructive = false,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.rowAction,
        destructive && styles.rowActionDestructive,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.rowActionPressed,
      ]}
    >
      <Text style={[styles.rowActionText, destructive && styles.rowActionDestructiveText]}>
        {label}
      </Text>
    </Pressable>
  );
}

function createStyles(palette: ThemeColors) {
  return StyleSheet.create({
  page: { gap: 22 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingCopy: { flex: 1 },
  loading: { minHeight: 140, justifyContent: 'center', alignItems: 'center' },
  overline: { color: palette.dirtyOrange, fontSize: 9, letterSpacing: 1.8, fontFamily: fontFamilies.semiBold, marginBottom: 8 },
  title: { color: palette.ink, fontSize: 31, letterSpacing: -1.1, fontFamily: fontFamilies.bold },
  subtitle: { color: palette.muted, fontSize: 13, fontFamily: fontFamilies.regular, marginTop: 7 },
  card: { padding: 22, borderRadius: 27, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.12, shadowRadius: 26, shadowOffset: { width: 0, height: 11 }, elevation: 5 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cardTitle: { color: palette.ink, fontSize: 17, letterSpacing: -0.3, fontFamily: fontFamilies.semiBold },
  cardSubtitle: { color: palette.muted, fontSize: 13, lineHeight: 20, fontFamily: fontFamilies.regular, marginTop: 4, marginBottom: 14 },
  userRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 18, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface },
  userRowNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  userIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  userControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  userControlsNarrow: { width: '100%', justifyContent: 'space-between' },
  avatar: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.yellowSoft },
  avatarText: { color: palette.dirtyOrange, fontSize: 15, fontFamily: fontFamilies.bold },
  userDetails: { flex: 1, minWidth: 0 },
  userName: { color: palette.ink, fontSize: 14, fontFamily: fontFamilies.semiBold },
  userEmail: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.regular, marginTop: 3 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' },
  rowAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surfaceSubtle },
  rowActionDestructive: { borderColor: palette.danger, backgroundColor: palette.paper },
  rowActionPressed: { opacity: 0.75 },
  rowActionText: { color: palette.ink, fontSize: 12, fontFamily: fontFamilies.semiBold },
  rowActionDestructiveText: { color: palette.danger },
  disabledButton: { opacity: 0.45 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: 'rgba(0,0,0,0.42)' },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 24, borderRadius: 28, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.2, shadowRadius: 40, shadowOffset: { width: 0, height: 18 }, elevation: 16 },
  modalTitle: { color: palette.ink, fontSize: 20, fontFamily: fontFamilies.bold },
  modalSubtitle: { color: palette.muted, fontSize: 12, lineHeight: 19, fontFamily: fontFamilies.regular, marginTop: 6, marginBottom: 15 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 9, marginTop: 14 },
  removeConfirmButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 17, borderRadius: 10, backgroundColor: palette.danger },
  roleBadge: { backgroundColor: palette.yellowSoft, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 7 },
  superadminBadge: { backgroundColor: palette.orangeSoft },
  roleText: { color: palette.statusInText, fontSize: 10, letterSpacing: 0.4, fontFamily: fontFamilies.bold },
  superadminText: { color: palette.statusLowText },
  emptyText: { color: palette.muted, fontSize: 13, fontFamily: fontFamilies.regular, paddingVertical: 14 },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  field: { flexGrow: 1, flexBasis: 230, marginBottom: 4 },
  label: { color: palette.ink, fontSize: 11, fontFamily: fontFamilies.semiBold, marginBottom: 6 },
  input: { height: 52, borderWidth: 1, borderColor: palette.line, borderRadius: 15, paddingHorizontal: 15, color: palette.ink, backgroundColor: palette.surfaceSubtle, fontSize: Platform.OS === 'web' ? 16 : 12, fontFamily: fontFamilies.regular },
  submitButton: { minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 19, borderRadius: 17, borderWidth: 1, borderColor: palette.glassEdge, borderBottomWidth: 3, borderBottomColor: palette.dirtyOrange, backgroundColor: palette.pumpkinOrange, shadowColor: palette.dirtyOrange, shadowOpacity: 0.32, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  submitPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  submitText: { color: '#fff', fontSize: 12, fontFamily: fontFamilies.semiBold },
  permissionNote: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 14, padding: 14, backgroundColor: palette.yellowSoft },
  permissionIcon: { width: 22, height: 22, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden', borderRadius: 8, backgroundColor: palette.burntYellow, color: '#211d1a', fontFamily: fontFamilies.bold },
  permissionText: { flex: 1, color: palette.ink, fontSize: 12, lineHeight: 19, fontFamily: fontFamilies.medium },
  feedback: { color: palette.dirtyOrange, fontSize: 12, lineHeight: 19, fontFamily: fontFamilies.medium, marginVertical: 6 },
  feedbackDanger: { color: palette.danger },
  });
}
