import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, SectionHeader } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import { latinDigits, num } from '../../src/lib/format';

/**
 * Habit categories (Stage 5): create, rename, recolour and delete. Deleting a
 * category never deletes habits — they simply lose their category link, which is
 * the least destructive outcome for the user's history.
 */
export default function HabitCategoriesScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const categories = useStore((s) => s.habitCategories);
  const activities = useStore((s) => s.activities);
  const addCategory = useStore((s) => s.addHabitCategory);
  const saveCategory = useStore((s) => s.saveHabitCategory);
  const removeCategory = useStore((s) => s.removeHabitCategory);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const startNew = () => {
    setEditing(null);
    setNameAr('');
    setNameEn('');
    setOpen(true);
  };
  const startEdit = (id: string) => {
    const found = categories.find((c) => c.id === id);
    if (!found) return;
    setEditing(id);
    setNameAr(found.nameAr);
    setNameEn(found.nameEn);
    setOpen(true);
  };
  const save = async () => {
    const title = nameAr.trim();
    if (!title) return;
    if (editing) {
      const found = categories.find((c) => c.id === editing);
      if (found) await saveCategory({ ...found, nameAr: title, nameEn: nameEn.trim() || title });
    } else {
      await addCategory({ nameAr: title, nameEn: nameEn.trim() || title, descAr: null, descEn: null, icon: 'star', color: null, sortOrder: categories.length });
    }
    setOpen(false);
  };

  const countOf = (id: string) => activities.filter((a) => a.categoryId === id && !a.archived).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader title={t('habitCats.title')} subtitle={t('habitCats.subtitle')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }}>
        <View>
          <SectionHeader title={t('habitCats.mine')} action={t('habitCats.new')} onAction={startNew} />
          <Card padded={false}>
            {categories.length === 0 ? (
              <Pressable onPress={startNew} style={styles.empty}>
                <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="plus" size={16} color={colors.primary} />
                </View>
                <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                  {t('habitCats.empty')}
                </T>
              </Pressable>
            ) : (
              categories.map((c, i) => (
                <View
                  key={c.id}
                  style={[
                    styles.row,
                    { flexDirection: rtl ? 'row-reverse' : 'row' },
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  ]}
                >
                  <View style={[styles.badge, { backgroundColor: c.color ?? colors.primarySoft }]}>
                    <Icon name="star" size={14} color={c.color ? colors.onPrimary : colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="body" weight="medium">
                      {lang === 'ar' ? c.nameAr : c.nameEn}
                    </T>
                    <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                      {`${t('habitCats.habits')}: ${num(countOf(c.id), lang)}`}
                    </T>
                  </View>
                  <Pressable onPress={() => startEdit(c.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.edit')}>
                    <Icon name="edit" size={15} color={colors.textFaint} />
                  </Pressable>
                  <Pressable
                    onPress={() => setConfirmDelete(confirmDelete === c.id ? null : c.id)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.delete')}
                  >
                    <Icon name="close" size={15} color={colors.textFaint} />
                  </Pressable>
                  {confirmDelete === c.id ? (
                    <Pressable onPress={async () => { await removeCategory(c.id); setConfirmDelete(null); }} style={{ paddingHorizontal: space(2) }}>
                      <T variant="tiny" color={colors.error}>
                        {t('common.confirm')}
                      </T>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
          </Card>
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('habitCats.deleteHint')}
          </T>
        </View>
      </ScrollView>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? t('common.edit') : t('habitCats.new')}
        footer={<Button label={t('common.save')} onPress={save} disabled={!nameAr.trim()} />}
      >
        <View style={{ gap: space(4) }}>
          <View>
            <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(2) }}>
              {t('habits.nameAr')}
            </T>
            <TextInput
              value={nameAr}
              onChangeText={setNameAr}
              placeholder={t('habitCats.namePlaceholder')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'right' }]}
            />
          </View>
          <View>
            <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(2) }}>
              {t('habits.nameEn')}
            </T>
            <TextInput
              value={nameEn}
              onChangeText={setNameEn}
              placeholder={t('habits.nameEn')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
            />
          </View>
          <T variant="tiny" color={colors.textFaint}>
            {`${latinDigits(String(categories.length))} ${t('habitCats.existing')}`}
          </T>
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  badge: { width: 30, height: 30, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: space(3), padding: space(4), flexDirection: 'row' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), paddingVertical: space(2.5) },
});
