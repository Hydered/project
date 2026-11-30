export interface Club {
  id: number;
  name: string;
  teacher: string;
  capacity: number;
  enrolled: number;
}

export interface ClubDraft {
  name: string;
  teacher: string;
  capacity: number;
}

export interface ClubStats {
  totalClubs: number;
  totalParticipants: number;
  availableSeats: number;
}
