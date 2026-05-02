type Attendee = { email?: string; name?: string; status?: string };

interface AttendeeInputValidation {
  name: string;
  email: string;
  error: string | null;
}

export function validateAttendeeInput(inputName: string, inputEmail: string, attendees: Attendee[]): AttendeeInputValidation {
  const name = inputName.trim();
  const email = inputEmail.trim().toLowerCase();

  if (!name && !email) {
    return { name, email, error: 'Enter a name or email.' };
  }

  const duplicate = attendees.some(
    (a) => (email && a.email?.toLowerCase() === email) || (name && a.name === name),
  );
  if (duplicate) {
    return { name, email, error: 'Already in the list.' };
  }

  return { name, email, error: null };
}
