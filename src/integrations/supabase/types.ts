export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      absences: {
        Row: {
          absence_date: string
          absence_type: string
          action: string
          created_at: string
          details: string | null
          faculty_id: string
          id: string
          resolved: boolean
          substitute_faculty_id: string | null
        }
        ComputedFields: never
        Insert: {
          absence_date: string
          absence_type?: string
          action?: string
          created_at?: string
          details?: string | null
          faculty_id: string
          id?: string
          resolved?: boolean
          substitute_faculty_id?: string | null
        }
        Update: {
          absence_date?: string
          absence_type?: string
          action?: string
          created_at?: string
          details?: string | null
          faculty_id?: string
          id?: string
          resolved?: boolean
          substitute_faculty_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "absences_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_substitute_faculty_id_fkey"
            columns: ["substitute_faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          attendance_date: string
          created_at: string
          day: string
          end_time: string
          faculty_id: string
          id: string
          section_id: string
          start_time: string
          status: string
          student_id: string
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_date: string
          created_at?: string
          day: string
          end_time: string
          faculty_id: string
          id?: string
          section_id: string
          start_time: string
          status?: string
          student_id: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          attendance_date?: string
          created_at?: string
          day?: string
          end_time?: string
          faculty_id?: string
          id?: string
          section_id?: string
          start_time?: string
          status?: string
          student_id?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      branches: {
        Row: {
          code: string
          college_id: string | null
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          college_id?: string | null
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          college_id?: string | null
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
        ]
      }
      college_secrets: {
        Row: {
          college_id: string
          created_at: string
          password_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          college_id: string
          created_at?: string
          password_hash: string
          updated_at?: string
        }
        Update: {
          college_id?: string
          created_at?: string
          password_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "college_secrets_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: true
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
        ]
      }
      colleges: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      crt_carry_forward: {
        Row: {
          created_at: string
          created_by: string | null
          faculty_id: string
          id: string
          missed_day: string
          missed_end_time: string
          missed_start_time: string
          notes: string
          room_id: string
          scheduled_day: string | null
          scheduled_end_time: string | null
          scheduled_start_time: string | null
          scheduled_version_id: string | null
          section_id: string
          status: string
          subject_id: string
          target_week_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          faculty_id: string
          id?: string
          missed_day: string
          missed_end_time: string
          missed_start_time: string
          notes?: string
          room_id: string
          scheduled_day?: string | null
          scheduled_end_time?: string | null
          scheduled_start_time?: string | null
          scheduled_version_id?: string | null
          section_id: string
          status?: string
          subject_id: string
          target_week_label?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          faculty_id?: string
          id?: string
          missed_day?: string
          missed_end_time?: string
          missed_start_time?: string
          notes?: string
          room_id?: string
          scheduled_day?: string | null
          scheduled_end_time?: string | null
          scheduled_start_time?: string | null
          scheduled_version_id?: string | null
          section_id?: string
          status?: string
          subject_id?: string
          target_week_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crt_carry_forward_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crt_carry_forward_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crt_carry_forward_scheduled_version_id_fkey"
            columns: ["scheduled_version_id"]
            isOneToOne: false
            referencedRelation: "timetable_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crt_carry_forward_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crt_carry_forward_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_types: {
        Row: {
          created_at: string
          display_order: number
          id: string
          max_marks: number
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          max_marks?: number
          name: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          max_marks?: number
          name?: string
        }
        Relationships: []
      }
      faculty: {
        Row: {
          available_days: string[]
          created_at: string
          department: string
          id: string
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          available_days?: string[]
          created_at?: string
          department?: string
          id?: string
          name: string
          user_id?: string | null
        }
        Update: {
          available_days?: string[]
          created_at?: string
          department?: string
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "faculty_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "auth_users_basic"
            referencedColumns: ["user_id"]
          },
        ]
      }
      faculty_assignments: {
        Row: {
          created_at: string
          faculty_id: string
          id: string
          section_id: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          faculty_id: string
          id?: string
          section_id: string
          subject_id: string
        }
        Update: {
          created_at?: string
          faculty_id?: string
          id?: string
          section_id?: string
          subject_id?: string
        }
        Relationships: []
      }
      faculty_availability: {
        Row: {
          day: string
          faculty_id: string
          id: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          day: string
          faculty_id: string
          id?: string
          start_time: string
        }
        Update: {
          day?: string
          faculty_id?: string
          id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "faculty_availability_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
        ]
      }
      faculty_sections: {
        Row: {
          faculty_id: string
          id: string
          section_id: string
        }
        ComputedFields: never
        Insert: {
          faculty_id: string
          id?: string
          section_id: string
        }
        Update: {
          faculty_id?: string
          id?: string
          section_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "faculty_sections_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faculty_sections_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      faculty_subjects: {
        Row: {
          faculty_id: string
          id: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          faculty_id: string
          id?: string
          subject_id: string
        }
        Update: {
          faculty_id?: string
          id?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "faculty_subjects_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faculty_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_group_faculty: {
        Row: {
          faculty_id: string
          id: string
          lab_group_id: string
        }
        ComputedFields: never
        Insert: {
          faculty_id: string
          id?: string
          lab_group_id: string
        }
        Update: {
          faculty_id?: string
          id?: string
          lab_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_group_faculty_lab_group_id_fkey"
            columns: ["lab_group_id"]
            isOneToOne: false
            referencedRelation: "lab_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_group_subjects: {
        Row: {
          id: string
          lab_group_id: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          lab_group_id: string
          subject_id: string
        }
        Update: {
          id?: string
          lab_group_id?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_group_subjects_lab_group_id_fkey"
            columns: ["lab_group_id"]
            isOneToOne: false
            referencedRelation: "lab_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          room_id: string | null
          section_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          room_id?: string | null
          section_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          room_id?: string | null
          section_id?: string
        }
        Relationships: []
      }
      lab_time_windows: {
        Row: {
          created_at: string
          day: string
          end_time: string
          id: string
          lab_group_id: string | null
          start_time: string
          subject_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          end_time: string
          id?: string
          lab_group_id?: string | null
          start_time: string
          subject_id?: string | null
        }
        Update: {
          created_at?: string
          day?: string
          end_time?: string
          id?: string
          lab_group_id?: string | null
          start_time?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lab_time_windows_lab_group_id_fkey"
            columns: ["lab_group_id"]
            isOneToOne: false
            referencedRelation: "lab_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_time_windows_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      marks: {
        Row: {
          created_at: string
          exam_type_id: string
          id: string
          marks_obtained: number
          max_marks: number
          student_id: string
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_type_id: string
          id?: string
          marks_obtained?: number
          max_marks?: number
          student_id: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          exam_type_id?: string
          id?: string
          marks_obtained?: number
          max_marks?: number
          student_id?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          college_id: string | null
          created_at: string
          full_name: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          college_id?: string | null
          created_at?: string
          full_name?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          college_id?: string | null
          created_at?: string
          full_name?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "auth_users_basic"
            referencedColumns: ["user_id"]
          },
        ]
      }
      rooms: {
        Row: {
          branch_id: string | null
          building: string
          capacity: number
          created_at: string
          floor: number
          id: string
          name: string
          section_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          building?: string
          capacity?: number
          created_at?: string
          floor?: number
          id?: string
          name: string
          section_id?: string | null
          type?: string
        }
        Update: {
          branch_id?: string | null
          building?: string
          capacity?: number
          created_at?: string
          floor?: number
          id?: string
          name?: string
          section_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      sections: {
        Row: {
          branch_id: string
          created_at: string
          home_room_id: string | null
          id: string
          name: string
          show_attendance: boolean
          show_marks: boolean
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          home_room_id?: string | null
          id?: string
          name: string
          show_attendance?: boolean
          show_marks?: boolean
        }
        Update: {
          branch_id?: string
          created_at?: string
          home_room_id?: string | null
          id?: string
          name?: string
          show_attendance?: boolean
          show_marks?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "sections_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sections_home_room_id_fkey"
            columns: ["home_room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      student_sections: {
        Row: {
          id: string
          section_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          section_id: string
          user_id: string
        }
        Update: {
          id?: string
          section_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_sections_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_sections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "auth_users_basic"
            referencedColumns: ["user_id"]
          },
        ]
      }
      students: {
        Row: {
          created_at: string
          id: string
          name: string
          roll_no: string
          section_id: string
          show_attendance: boolean
          show_marks: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          roll_no: string
          section_id: string
          show_attendance?: boolean
          show_marks?: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          roll_no?: string
          section_id?: string
          show_attendance?: boolean
          show_marks?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      subject_branch_hours: {
        Row: {
          branch_id: string
          created_at: string
          hours_per_week: number
          id: string
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          hours_per_week?: number
          id?: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          hours_per_week?: number
          id?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_branch_hours_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_branch_hours_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          code: string
          color_index: number
          created_at: string
          hours_per_week: number
          id: string
          linked_subject_id: string | null
          name: string
          type: string
        }
        ComputedFields: never
        Insert: {
          code: string
          color_index?: number
          created_at?: string
          hours_per_week?: number
          id?: string
          linked_subject_id?: string | null
          name: string
          type?: string
        }
        Update: {
          code?: string
          color_index?: number
          created_at?: string
          hours_per_week?: number
          id?: string
          linked_subject_id?: string | null
          name?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_linked_subject_id_fkey"
            columns: ["linked_subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_backup: {
        Row: {
          absence_id: string | null
          created_at: string
          day: string
          end_time: string
          faculty_id: string
          id: string
          original_entry_id: string
          room_id: string
          section_id: string
          start_time: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          absence_id?: string | null
          created_at?: string
          day: string
          end_time: string
          faculty_id: string
          id?: string
          original_entry_id: string
          room_id: string
          section_id: string
          start_time: string
          subject_id: string
        }
        Update: {
          absence_id?: string | null
          created_at?: string
          day?: string
          end_time?: string
          faculty_id?: string
          id?: string
          original_entry_id?: string
          room_id?: string
          section_id?: string
          start_time?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_backup_absence_id_fkey"
            columns: ["absence_id"]
            isOneToOne: false
            referencedRelation: "absences"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_entries: {
        Row: {
          created_at: string
          day: string
          end_time: string
          faculty_id: string
          id: string
          import_id: string | null
          room_id: string
          section_id: string
          start_time: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          end_time: string
          faculty_id: string
          id?: string
          import_id?: string | null
          room_id: string
          section_id: string
          start_time: string
          subject_id: string
        }
        Update: {
          created_at?: string
          day?: string
          end_time?: string
          faculty_id?: string
          id?: string
          import_id?: string | null
          room_id?: string
          section_id?: string
          start_time?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_entries_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_entries_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "timetable_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_entries_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_entries_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_entries_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_imports: {
        Row: {
          created_at: string
          created_by: string | null
          entry_count: number
          file_name: string
          id: string
          name: string
          section_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          entry_count?: number
          file_name?: string
          id?: string
          name: string
          section_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entry_count?: number
          file_name?: string
          id?: string
          name?: string
          section_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_imports_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_version_entries: {
        Row: {
          adjustment_label: string
          created_at: string
          day: string
          end_time: string
          faculty_id: string
          id: string
          original_entry_id: string | null
          room_id: string
          section_id: string
          start_time: string
          subject_id: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          adjustment_label?: string
          created_at?: string
          day: string
          end_time: string
          faculty_id: string
          id?: string
          original_entry_id?: string | null
          room_id: string
          section_id: string
          start_time: string
          subject_id: string
          version_id: string
        }
        Update: {
          adjustment_label?: string
          created_at?: string
          day?: string
          end_time?: string
          faculty_id?: string
          id?: string
          original_entry_id?: string | null
          room_id?: string
          section_id?: string
          start_time?: string
          subject_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_version_entries_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_version_entries_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_version_entries_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_version_entries_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_version_entries_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "timetable_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_versions: {
        Row: {
          created_at: string
          created_by: string | null
          generation_type: string
          id: string
          name: string
          notes: string
          section_id: string
          source_version_id: string | null
          total_classes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          generation_type?: string
          id?: string
          name: string
          notes?: string
          section_id: string
          source_version_id?: string | null
          total_classes?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          generation_type?: string
          id?: string
          name?: string
          notes?: string
          section_id?: string
          source_version_id?: string | null
          total_classes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_versions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_versions_source_version_id_fkey"
            columns: ["source_version_id"]
            isOneToOne: false
            referencedRelation: "timetable_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "auth_users_basic"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Views: {
      auth_users_basic: {
        Row: {
          email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          user_id?: string | null
        }
        Update: {
          email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      join_college: {
        Args: { _college_name: string; _password: string }
        Returns: string
      }
      set_college_password: {
        Args: { _college_id: string; _password: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "teacher" | "student"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "teacher", "student"],
    },
  },
} as const
