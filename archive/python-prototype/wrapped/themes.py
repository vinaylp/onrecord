"""Palettes. Every slide is drawn from one of these, and nothing else."""

THEMES = {
    "ink":      {"bg": "#0D0C0B", "card": "#171614", "ink": "#F5F2EA", "dim": "#8B857A",
                 "a1": "#F5F2EA", "a2": "#C8B68A", "grid": "#2A2724"},
    "forest":   {"bg": "#0D2A21", "card": "#123127", "ink": "#F4F0E6", "dim": "#8FA79A",
                 "a1": "#00A070", "a2": "#E07A28", "grid": "#1D4234"},
    "cobalt":   {"bg": "#071331", "card": "#0C1C42", "ink": "#EEF3FF", "dim": "#8296BE",
                 "a1": "#4C8DFF", "a2": "#FFC24C", "grid": "#152A57"},
    "paper":    {"bg": "#F7F5F0", "card": "#FFFFFF", "ink": "#16130F", "dim": "#6B645A",
                 "a1": "#257DE0", "a2": "#F47230", "grid": "#DED8CC"},
    "ember":    {"bg": "#1A0E0A", "card": "#241310", "ink": "#FFF1E8", "dim": "#A98A7A",
                 "a1": "#FF6B35", "a2": "#FFC971", "grid": "#3A1F18"},
    "plum":     {"bg": "#170F26", "card": "#1F1533", "ink": "#F3EDFF", "dim": "#9C8CB8",
                 "a1": "#B07CFF", "a2": "#5BE7C4", "grid": "#2C1F45"},
    "signal":   {"bg": "#101010", "card": "#191919", "ink": "#FFFFFF", "dim": "#8A8A8A",
                 "a1": "#D6FF4B", "a2": "#FF4B81", "grid": "#262626"},
    "sea":      {"bg": "#04202B", "card": "#072C3A", "ink": "#EAF7FB", "dim": "#7EA3B0",
                 "a1": "#2FC6D9", "a2": "#FFD166", "grid": "#0C3D4F"},
}
DEFAULT = "ink"
