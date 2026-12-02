import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '../theme/tokens';

/**
 * Renderer Markdown nhẹ, không cần thư viện ngoài.
 *
 * Hỗ trợ: **đậm**, *nghiêng*, `code`, [link](url), # tiêu đề, - gạch đầu dòng,
 * 1. danh sách số, > trích dẫn, ```khối code```, --- đường kẻ.
 */
export interface MarkdownProps {
  children: string;
  color?: string;
  onLinkPress?: (url: string) => void;
}

const INLINE_RE =
  /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*\n]+\*|_[^_\n]+_)/g;

function openLink(url: string, onLinkPress?: (url: string) => void) {
  if (onLinkPress) {
    onLinkPress(url);
    return;
  }
  Linking.openURL(url).catch(() => {});
}

function renderInline(
  text: string,
  baseColor: string,
  onLinkPress?: (url: string) => void
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;

  INLINE_RE.lastIndex = 0;
  while ((match = INLINE_RE.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(
        <Text key={`txt${index++}`} style={{ color: baseColor }}>
          {text.slice(last, match.index)}
        </Text>
      );
    }

    const token = match[0];

    if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <Text key={`bold${index++}`} style={{ color: baseColor, fontWeight: '700' }}>
          {token.slice(2, -2)}
        </Text>
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <Text key={`code${index++}`} style={styles.inlineCode}>
          {token.slice(1, -1)}
        </Text>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1];
        const url = linkMatch[2];
        nodes.push(
          <Text key={`link${index++}`} style={styles.link} onPress={() => openLink(url, onLinkPress)}>
            {label}
          </Text>
        );
      } else {
        nodes.push(
          <Text key={`raw${index++}`} style={{ color: baseColor }}>
            {token}
          </Text>
        );
      }
    } else {
      nodes.push(
        <Text key={`italic${index++}`} style={{ color: baseColor, fontStyle: 'italic' }}>
          {token.slice(1, -1)}
        </Text>
      );
    }

    last = match.index + token.length;
  }

  if (last < text.length) {
    nodes.push(
      <Text key={`tail${index++}`} style={{ color: baseColor }}>
        {text.slice(last)}
      </Text>
    );
  }

  return nodes.length > 0 ? nodes : [<Text key="empty" style={{ color: baseColor }}>{text}</Text>];
}

export function Markdown({ children, color = colors.text, onLinkPress }: MarkdownProps) {
  const source = (children || '').replace(/\r\n/g, '\n');
  const lines = source.split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Khối code ```
    if (/^\s*```/.test(line)) {
      const lang = line.replace(/^\s*```/, '').trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <View key={`code${key++}`} style={styles.codeBlock}>
          {lang ? <Text style={styles.codeLang}>{lang}</Text> : null}
          <Text style={styles.codeText}>{codeLines.join('\n')}</Text>
        </View>
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<View key={`hr${key++}`} style={styles.hr} />);
      i++;
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      blocks.push(
        <Text
          key={`h${key++}`}
          style={[
            styles.heading,
            level === 1 && styles.h1,
            level === 2 && styles.h2,
            level === 3 && styles.h3,
            { color },
          ]}
        >
          {renderInline(heading[2], color, onLinkPress)}
        </Text>
      );
      i++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push(
        <View key={`q${key++}`} style={styles.quote}>
          <Text style={[styles.quoteText, { color }]}>
            {renderInline(quoteLines.join(' '), color, onLinkPress)}
          </Text>
        </View>
      );
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i++;
      }
      blocks.push(
        <View key={`ul${key++}`} style={styles.listBlock}>
          {items.map((item, idx) => (
            <View key={`uli${key++}_${idx}`} style={styles.listRow}>
              <Text style={[styles.bullet, { color }]}>•</Text>
              <Text style={[styles.listText, { color }]}>
                {renderInline(item, color, onLinkPress)}
              </Text>
            </View>
          ))}
        </View>
      );
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <View key={`ol${key++}`} style={styles.listBlock}>
          {items.map((item, idx) => (
            <View key={`oli${key++}_${idx}`} style={styles.listRow}>
              <Text style={[styles.bullet, { color }]}>{idx + 1}.</Text>
              <Text style={[styles.listText, { color }]}>
                {renderInline(item, color, onLinkPress)}
              </Text>
            </View>
          ))}
        </View>
      );
      continue;
    }

    blocks.push(
      <Text key={`p${key++}`} style={[styles.paragraph, { color }]}>
        {renderInline(line, color, onLinkPress)}
      </Text>
    );
    i++;
  }

  return <View>{blocks}</View>;
}

const styles = StyleSheet.create({
  paragraph: { fontSize: fontSize.base, lineHeight: 21, marginBottom: spacing.xs },
  heading: { fontWeight: '800', marginTop: spacing.sm, marginBottom: spacing.xs },
  h1: { fontSize: fontSize.xl },
  h2: { fontSize: fontSize.lg },
  h3: { fontSize: fontSize.base + 1 },
  inlineCode: {
    fontSize: fontSize.md,
    color: colors.brandDark,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  codeBlock: {
    backgroundColor: '#1E1E28',
    borderRadius: radius.md,
    padding: spacing.md,
    marginVertical: spacing.xs,
  },
  codeLang: { fontSize: 10, color: '#8B8B9E', marginBottom: 4, textTransform: 'uppercase' },
  codeText: { fontSize: fontSize.md, color: '#E6E6F0', fontFamily: 'monospace', lineHeight: 18 },
  link: { color: colors.accent, textDecorationLine: 'underline' },
  hr: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: colors.brand,
    paddingLeft: spacing.md,
    marginVertical: spacing.xs,
  },
  quoteText: { fontSize: fontSize.base, lineHeight: 21, fontStyle: 'italic' },
  listBlock: { marginVertical: spacing.xs },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 3 },
  bullet: { fontSize: fontSize.base, lineHeight: 21, marginRight: spacing.sm, minWidth: 14 },
  listText: { flex: 1, fontSize: fontSize.base, lineHeight: 21 },
});

