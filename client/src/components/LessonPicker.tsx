import { useEffect, useState } from 'react';
import { fetchProfile, updateCurrentLesson, type Profile } from '../api';

export function LessonPicker() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchProfile().then(setProfile).catch((err) => console.error(err));
  }, []);

  if (!profile) return null;

  const handleChange = async (lesson: number) => {
    setSaving(true);
    try {
      setProfile(await updateCurrentLesson(lesson));
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <label className="flex items-center gap-2 text-xs text-slate-400">
      <span>Lesson</span>
      <select
        value={profile.currentLesson}
        disabled={saving}
        onChange={(e) => handleChange(Number(e.target.value))}
        className="rounded-md bg-slate-800 border border-slate-600 px-2 py-1 text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-400"
      >
        {Array.from({ length: profile.lessonCount }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            第{n}課{profile.ingestedLessons.includes(n) ? '' : ' (no content yet)'}
          </option>
        ))}
      </select>
    </label>
  );
}
