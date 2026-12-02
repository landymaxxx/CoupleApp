import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  AIConfig,
  DEFAULT_SYSTEM_PROMPT,
  OWNER_USERNAME,
  askAI,
  isAIAdmin,
  isConfigReady,
  listModels,
  loadAIConfig,
  normalizeBaseUrl,
  saveAIConfig,
} from '../lib/ai';
import { SearchProvider, searchWeb } from '../lib/web';

interface AISettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

const BASE_URL_PLACEHOLDER = 'https://api.openai.com/v1';
const MODEL_PLACEHOLDER = 'gpt-4o-mini';

const PROVIDER_OPTIONS: { id: SearchProvider; label: string }[] = [
  { id: 'auto', label: 'Tự động' },
  { id: 'tavily', label: 'Tavily' },
  { id: 'brave', label: 'Brave' },
  { id: 'serper', label: 'Serper' },
];

export default function AISettingsModal({ visible, onClose }: AISettingsModalProps) {
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [proxyUrl, setProxyUrl] = useState('');

  const [webEnabled, setWebEnabled] = useState(false);
  const [searchProvider, setSearchProvider] = useState<SearchProvider>('auto');
  const [searchApiKey, setSearchApiKey] = useState('');
  const [webMaxResults, setWebMaxResults] = useState('5');
  const [testingWeb, setTestingWeb] = useState(false);
  const [canEdit, setCanEdit] = useState(true);

  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelQuery, setModelQuery] = useState('');
  const [loadingModels, setLoadingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    if (!q) return models;
    return models.filter((id) => id.toLowerCase().includes(q));
  }, [models, modelQuery]);

  const buildConfig = (): AIConfig => ({
    baseUrl: normalizeBaseUrl(baseUrl),
    apiKey: apiKey.trim(),
    model: model.trim(),
    systemPrompt: systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT,
    proxyUrl: proxyUrl.trim(),
    webEnabled,
    searchProvider,
    searchApiKey: searchApiKey.trim(),
    webMaxResults: Math.min(Math.max(Number(webMaxResults) || 5, 1), 10),
  });

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    (async () => {
      try {
        // Chỉ tài khoản Landy được sửa; người khác chỉ đọc và chat.
        const admin = await isAIAdmin();
        if (!alive) return;
        setCanEdit(admin);

        const cfg = await loadAIConfig();
        if (!alive || !cfg) return;
        setBaseUrl(cfg.baseUrl || '');
        setApiKey(admin ? cfg.apiKey || '' : '');
        setModel(cfg.model || '');
        setSystemPrompt(cfg.systemPrompt || DEFAULT_SYSTEM_PROMPT);
        setProxyUrl(cfg.proxyUrl || '');
        setWebEnabled(!!cfg.webEnabled);
        setSearchProvider(cfg.searchProvider || 'auto');
        setSearchApiKey(admin ? cfg.searchApiKey || '' : '');
        setWebMaxResults(String(cfg.webMaxResults ?? 5));
      } catch (error: any) {
        Alert.alert('Lỗi', error?.message ?? 'Không đọc được cấu hình.');
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible]);

  const handleFetchModels = async () => {
    setLoadingModels(true);
    try {
      const ids = await listModels(buildConfig());
      setModels(ids);
      if (!model.trim() && ids.length > 0) setModel(ids[0]);
      Alert.alert('Lấy model thành công ✅', `Tìm thấy ${ids.length} model. Chọn bên dưới.`);
    } catch (error: any) {
      Alert.alert('Không lấy được danh sách model', error?.message ?? 'Lỗi không xác định.');
    } finally {
      setLoadingModels(false);
    }
  };

  const handleTest = async () => {
    const cfg = buildConfig();
    if (!isConfigReady(cfg)) {
      Alert.alert('Thiếu thông tin', 'Cần Base URL, API key và Model trước khi kiểm tra.');
      return;
    }
    setTesting(true);
    try {
      const reply = await askAI(
        [{ role: 'user', content: 'Xin chào, hãy trả lời đúng một từ: OK' }],
        cfg
      );
      Alert.alert('Kết nối thành công ✅', `Model "${cfg.model}" phản hồi:\n\n${reply}`);
    } catch (error: any) {
      Alert.alert('Kết nối thất bại ❌', error?.message ?? 'Lỗi không xác định.');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    const cfg = buildConfig();
    if (!isConfigReady(cfg)) {
      Alert.alert('Thiếu thông tin', 'Cần Base URL, Model và API key (hoặc Proxy URL) để lưu.');
      return;
    }
    setSaving(true);
    try {
      await saveAIConfig(cfg);
      Alert.alert('Đã lưu ✅', 'Cấu hình AI đã được lưu cho tài khoản này.');
      onClose();
    } catch (error: any) {
      Alert.alert('Lỗi lưu cấu hình', error?.message ?? 'Lỗi không xác định.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestWeb = async () => {
    setTestingWeb(true);
    try {
      const results = await searchWeb('tin tức Việt Nam hôm nay', {
        provider: searchProvider,
        apiKey: searchApiKey.trim(),
        maxResults: Math.min(Math.max(Number(webMaxResults) || 5, 1), 10),
      });
      if (results.length === 0) {
        Alert.alert(
          'Không có kết quả',
          'Nguồn tìm kiếm trả về rỗng. Thử lại, hoặc chọn provider có API key.'
        );
      } else {
        Alert.alert(
          `Tra cứu OK ✅ (${results.length} kết quả)`,
          results
            .slice(0, 3)
            .map((r, i) => `${i + 1}. ${r.title || r.url}\n${r.url}`)
            .join('\n\n')
        );
      }
    } catch (error: any) {
      Alert.alert('Tra cứu thất bại ❌', error?.message ?? 'Lỗi không xác định.');
    } finally {
      setTestingWeb(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>Cấu hình AI ⚙️</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {!canEdit && (
              <View style={styles.readOnlyBox}>
                <Text style={styles.readOnlyTitle}>
                  🔒 Cấu hình AI do tài khoản {OWNER_USERNAME} quản lý
                </Text>
                <Text style={styles.readOnlyText}>
                  Bạn không cần cấu hình gì cả — cứ vào tab Chat, chọn phòng &quot;Trợ lý AI 🤖&quot; và
                  nhắn. Bot sẽ dùng chung API key của {OWNER_USERNAME}.
                </Text>
                <Text style={styles.readOnlyText}>
                  Model hiện tại:{' '}
                  <Text style={styles.readOnlyBold}>{model || '(chưa đặt)'}</Text>
                  {webEnabled ? ' · 🌐 có duyệt web' : ''}
                </Text>
              </View>
            )}

            {canEdit && (
              <View>
            <Text style={styles.hint}>
              Dùng được với mọi endpoint OpenAI-compatible. Đổi provider chỉ cần đổi Base URL + Model + Key.
            </Text>

            <Text style={styles.label}>Base URL</Text>
            <TextInput
              style={styles.input}
              placeholder={BASE_URL_PLACEHOLDER}
              placeholderTextColor="#AAA"
              value={baseUrl}
              onChangeText={setBaseUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <Text style={styles.sublabel}>
              Ví dụ: https://api.openai.com/v1 · https://api.deepseek.com/v1 · http://192.168.1.10:11434/v1
            </Text>

            <Text style={styles.label}>API Key</Text>
            <View style={styles.keyRow}>
              <TextInput
                style={[styles.input, styles.keyInput]}
                placeholder="sk-..."
                placeholderTextColor="#AAA"
                value={apiKey}
                onChangeText={setApiKey}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={!showKey}
              />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowKey((v) => !v)}>
                <Text style={styles.eyeText}>{showKey ? '🙈' : '👁'}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Model ID</Text>
            <TextInput
              style={styles.input}
              placeholder={MODEL_PLACEHOLDER}
              placeholderTextColor="#AAA"
              value={model}
              onChangeText={setModel}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TouchableOpacity
              style={[styles.secondaryBtn, loadingModels && styles.btnDisabled]}
              onPress={handleFetchModels}
              disabled={loadingModels}
            >
              {loadingModels ? (
                <ActivityIndicator size="small" color="#FF4B4B" />
              ) : (
                <Text style={styles.secondaryBtnText}>📋 Lấy danh sách model</Text>
              )}
            </TouchableOpacity>

            {models.length > 0 && (
              <View style={styles.modelBox}>
                <View style={styles.modelBoxHeader}>
                  <Text style={styles.modelCount}>
                    {filteredModels.length}/{models.length} model — chọn 1
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setModels([]);
                      setModelQuery('');
                    }}
                  >
                    <Text style={styles.modelClose}>✕</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={[styles.input, styles.modelSearch]}
                  placeholder="Tìm model..."
                  placeholderTextColor="#AAA"
                  value={modelQuery}
                  onChangeText={setModelQuery}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <ScrollView
                  style={styles.modelScroll}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {filteredModels.map((id) => (
                    <TouchableOpacity
                      key={id}
                      style={[styles.modelRow, id === model && styles.modelRowActive]}
                      onPress={() => setModel(id)}
                    >
                      <Text
                        style={[styles.modelRowText, id === model && styles.modelRowTextActive]}
                        numberOfLines={1}
                      >
                        {id}
                      </Text>
                      {id === model && <Text style={styles.modelRowCheck}>✓</Text>}
                    </TouchableOpacity>
                  ))}

                  {filteredModels.length === 0 && (
                    <Text style={styles.modelEmpty}>Không có model khớp &quot;{modelQuery}&quot;</Text>
                  )}
                </ScrollView>
              </View>
            )}

            <View style={styles.webBox}>
              <View style={styles.webHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.webTitle}>🌐 Duyệt web realtime</Text>
                  <Text style={styles.webSub}>Bot tự tra cứu internet và trích dẫn nguồn</Text>
                </View>
                <Switch
                  value={webEnabled}
                  onValueChange={setWebEnabled}
                  trackColor={{ false: '#DDDDDD', true: '#FF4B4B' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {webEnabled && (
                <View>
                  <Text style={styles.label}>Nguồn tìm kiếm</Text>
                  <View style={styles.providerRow}>
                    {PROVIDER_OPTIONS.map((opt) => (
                      <TouchableOpacity
                        key={opt.id}
                        style={[
                          styles.providerChip,
                          searchProvider === opt.id && styles.providerChipActive,
                        ]}
                        onPress={() => setSearchProvider(opt.id)}
                      >
                        <Text
                          style={[
                            styles.providerChipText,
                            searchProvider === opt.id && styles.providerChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {searchProvider === 'auto' ? (
                    <Text style={styles.sublabel}>
                      Không cần key: DuckDuckGo Lite để tìm + r.jina.ai để đọc nội dung trang.
                    </Text>
                  ) : (
                    <View>
                      <Text style={styles.label}>Search API key ({searchProvider})</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Dán key tìm kiếm..."
                        placeholderTextColor="#AAA"
                        value={searchApiKey}
                        onChangeText={setSearchApiKey}
                        autoCapitalize="none"
                        autoCorrect={false}
                        secureTextEntry
                      />
                    </View>
                  )}

                  <Text style={styles.label}>Số kết quả tối đa (1-10)</Text>
                  <TextInput
                    style={styles.input}
                    value={webMaxResults}
                    onChangeText={setWebMaxResults}
                    keyboardType="number-pad"
                    placeholder="5"
                    placeholderTextColor="#AAA"
                  />

                  <TouchableOpacity
                    style={[styles.secondaryBtn, testingWeb && styles.btnDisabled]}
                    onPress={handleTestWeb}
                    disabled={testingWeb}
                  >
                    {testingWeb ? (
                      <ActivityIndicator size="small" color="#FF4B4B" />
                    ) : (
                      <Text style={styles.secondaryBtnText}>🔎 Thử tra cứu</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.testBtn, testing && styles.btnDisabled]}
                onPress={handleTest}
                disabled={testing}
              >
                {testing ? (
                  <ActivityIndicator size="small" color="#FF4B4B" />
                ) : (
                  <Text style={styles.testBtnText}>🔌 Kiểm tra kết nối</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveBtn, saving && styles.btnDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.saveBtnText}>💾 Lưu</Text>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={() => setShowAdvanced((v) => !v)} style={styles.advancedToggle}>
              <Text style={styles.advancedToggleText}>
                {showAdvanced ? '▾' : '▸'} Nâng cao (System prompt, Proxy)
              </Text>
            </TouchableOpacity>

            {showAdvanced && (
              <View>
                <Text style={styles.label}>System prompt</Text>
                <TextInput
                  style={[styles.input, styles.multiline]}
                  value={systemPrompt}
                  onChangeText={setSystemPrompt}
                  multiline
                  placeholder="Tính cách của bot..."
                  placeholderTextColor="#AAA"
                />

                <Text style={styles.label}>Proxy URL (tuỳ chọn)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="https://my-worker.example.workers.dev"
                  placeholderTextColor="#AAA"
                  value={proxyUrl}
                  onChangeText={setProxyUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                <Text style={styles.sublabel}>
                  Nếu điền, app gọi qua proxy và KHÔNG gửi API key (key nằm ở proxy). Để trống = gọi thẳng provider.
                </Text>
              </View>
            )}

            <Text style={styles.warning}>
              ⚠️ Cấu hình lưu dùng chung trên Firebase nên mọi tài khoản đều dùng được key này. Đừng commit key vào GitHub.
            </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: { fontSize: 18, fontWeight: 'bold', color: '#333333' },
  closeBtn: { padding: 6 },
  closeBtnText: { fontSize: 20, color: '#888888', fontWeight: 'bold' },
  hint: { fontSize: 12, color: '#777777', marginBottom: 12, lineHeight: 17 },
  label: { fontSize: 13, fontWeight: '700', color: '#333333', marginTop: 10, marginBottom: 6 },
  sublabel: { fontSize: 11, color: '#999999', marginTop: 4, lineHeight: 15 },
  input: {
    backgroundColor: '#F1F3F5',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#333333',
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  keyRow: { flexDirection: 'row', alignItems: 'center' },
  keyInput: { flex: 1 },
  eyeBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  eyeText: { fontSize: 18 },
  secondaryBtn: {
    marginTop: 12,
    backgroundColor: '#FFEAEA',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#FF4B4B', fontWeight: 'bold', fontSize: 13 },
  btnDisabled: { opacity: 0.6 },
  webBox: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#FFE0E0',
    backgroundColor: '#FFF8F8',
    borderRadius: 12,
    padding: 10,
  },
  webHeader: { flexDirection: 'row', alignItems: 'center' },
  webTitle: { fontSize: 14, fontWeight: 'bold', color: '#333333' },
  webSub: { fontSize: 11, color: '#888888', marginTop: 2 },
  providerRow: { flexDirection: 'row', flexWrap: 'wrap' },
  providerChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
    marginBottom: 6,
  },
  providerChipActive: { backgroundColor: '#FF4B4B', borderColor: '#FF4B4B' },
  providerChipText: { fontSize: 11, color: '#555555' },
  providerChipTextActive: { color: '#FFFFFF', fontWeight: 'bold' },
  modelBox: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 12,
    padding: 8,
  },
  modelBoxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  modelCount: { fontSize: 11, color: '#666666', fontWeight: '600' },
  modelClose: { fontSize: 14, color: '#999999', paddingHorizontal: 6 },
  modelSearch: { paddingVertical: 7, fontSize: 12, marginBottom: 6 },
  modelScroll: { maxHeight: 220 },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  modelRowActive: { backgroundColor: '#FF4B4B' },
  modelRowText: { fontSize: 12, color: '#333333', flex: 1 },
  modelRowTextActive: { color: '#FFFFFF', fontWeight: 'bold' },
  modelRowCheck: { color: '#FFFFFF', fontWeight: 'bold', marginLeft: 6 },
  modelEmpty: { fontSize: 12, color: '#999999', padding: 8 },
  rowBtns: { flexDirection: 'row', marginTop: 16 },
  testBtn: {
    flex: 1,
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: '#FF4B4B',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    marginRight: 8,
  },
  testBtnText: { color: '#FF4B4B', fontWeight: 'bold', fontSize: 13 },
  saveBtn: {
    flex: 1,
    backgroundColor: '#FF4B4B',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
  advancedToggle: { marginTop: 16, paddingVertical: 6 },
  advancedToggleText: { color: '#888888', fontSize: 12, fontWeight: '600' },
  warning: {
    marginTop: 16,
    fontSize: 11,
    color: '#B25E00',
    backgroundColor: '#FFF6E5',
    borderRadius: 10,
    padding: 10,
    lineHeight: 16,
  },
  readOnlyBox: {
    backgroundColor: '#EEF4FF',
    borderWidth: 1,
    borderColor: '#D6E4FF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 4,
  },
  readOnlyTitle: { fontSize: 13, fontWeight: 'bold', color: '#1B4FD8' },
  readOnlyText: { fontSize: 12, color: '#33415C', marginTop: 6, lineHeight: 17 },
  readOnlyBold: { fontWeight: 'bold', color: '#1B4FD8' },
});

