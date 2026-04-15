type FacultyLike = {
  id: string;
  available_days?: string[] | null;
};

type FacultySubjectLike = {
  faculty_id: string;
  subject_id: string;
};

type FacultySectionLike = {
  faculty_id: string;
  section_id: string;
};

type FacultyAvailabilityLike = {
  faculty_id: string;
  day: string;
  start_time: string;
};

type TimetableEntryLike = {
  id?: string;
  faculty_id: string;
  day: string;
  start_time: string;
};

export function buildFacultySubjectMap(rows: FacultySubjectLike[]) {
  const map: Record<string, Set<string>> = {};

  rows.forEach((row) => {
    if (!map[row.faculty_id]) {
      map[row.faculty_id] = new Set();
    }

    map[row.faculty_id].add(row.subject_id);
  });

  return map;
}

export function buildFacultySectionMap(rows: FacultySectionLike[]) {
  const map: Record<string, Set<string>> = {};

  rows.forEach((row) => {
    if (!map[row.section_id]) {
      map[row.section_id] = new Set();
    }

    map[row.section_id].add(row.faculty_id);
  });

  return map;
}

export function buildFacultyAvailabilityMap(rows: FacultyAvailabilityLike[]) {
  const map: Record<string, Record<string, Set<string>>> = {};

  rows.forEach((row) => {
    if (!map[row.faculty_id]) {
      map[row.faculty_id] = {};
    }

    if (!map[row.faculty_id][row.day]) {
      map[row.faculty_id][row.day] = new Set();
    }

    map[row.faculty_id][row.day].add(row.start_time);
  });

  return map;
}

export function isFacultyAvailableAtSlot(
  faculty: FacultyLike,
  day: string,
  startTime: string,
  facultyAvailabilityMap: Record<string, Record<string, Set<string>>>
) {
  if (faculty.available_days?.length && !faculty.available_days.includes(day)) {
    return false;
  }

  const availabilityByDay = facultyAvailabilityMap[faculty.id];
  const timedAvailability = availabilityByDay?.[day];

  if (timedAvailability && timedAvailability.size > 0) {
    return timedAvailability.has(startTime);
  }

  return true;
}

export function isFacultyBusyAtSlot(
  entries: TimetableEntryLike[],
  facultyId: string,
  day: string,
  startTime: string,
  ignoreEntryId?: string
) {
  return entries.some(
    (entry) =>
      entry.faculty_id === facultyId &&
      entry.day === day &&
      entry.start_time === startTime &&
      entry.id !== ignoreEntryId
  );
}

export function getEligibleFacultyForSection<TFaculty extends FacultyLike>(params: {
  faculty: TFaculty[];
  facultySectionMap: Record<string, Set<string>>;
  facultySubjectMap: Record<string, Set<string>>;
  sectionId: string;
  subjectIds: string[];
}) {
  const { faculty, facultySectionMap, facultySubjectMap, sectionId, subjectIds } = params;
  const assignedFacultyIds = facultySectionMap[sectionId] ?? new Set<string>();

  return faculty.filter(
    (member) =>
      assignedFacultyIds.has(member.id) &&
      subjectIds.some((subjectId) => facultySubjectMap[member.id]?.has(subjectId))
  );
}

export function getQualifiedFaculty<TFaculty extends FacultyLike>(params: {
  faculty: TFaculty[];
  facultySubjectMap: Record<string, Set<string>>;
  subjectIds: string[];
  excludeFacultyId?: string;
}) {
  const { faculty, facultySubjectMap, subjectIds, excludeFacultyId } = params;

  return faculty.filter(
    (member) =>
      member.id !== excludeFacultyId &&
      subjectIds.some((subjectId) => facultySubjectMap[member.id]?.has(subjectId))
  );
}