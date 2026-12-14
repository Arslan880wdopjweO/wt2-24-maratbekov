function formatClock(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
}

function getCapacityCategory(maxVisitorsAtOnce) {
  if (maxVisitorsAtOnce <= 25) {
    return { key: "small", label: "Small capacity", tone: "green" };
  }
  if (maxVisitorsAtOnce <= 100) {
    return { key: "medium", label: "Medium capacity", tone: "yellow" };
  }
  return { key: "large", label: "Large capacity", tone: "orange" };
}

/** Pure variant 24 calculator. Times in the schedule are relative to opening. */
export function calculateExhibitionCapacity(input) {
  const maxVisitorsAtOnce = Math.floor(input.hallArea / input.m2PerVisitor);
  const totalOpenMinutes = input.openingHours * 60;
  const slotsPerDay = Math.floor((totalOpenMinutes + 1e-9) / input.visitLengthMin);
  const visitorsPerDay = maxVisitorsAtOnce * slotsPerDay;
  const schedule = Array.from({ length: slotsPerDay }, (_, index) => {
    const startMinute = index * input.visitLengthMin;
    const endMinute = startMinute + input.visitLengthMin;
    return {
      slot: index + 1,
      start: formatClock(startMinute),
      end: formatClock(endMinute),
    };
  });

  return {
    maxVisitorsAtOnce,
    slotsPerDay,
    visitorsPerDay,
    schedule,
    capacityCategory: getCapacityCategory(maxVisitorsAtOnce),
  };
}
