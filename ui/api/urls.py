from django.urls import path

from .views import note_content, note_save, note_search, notes_tree

urlpatterns = [
    path('tree/', notes_tree, name='notes-tree'),
    path('file/', note_content, name='notes-file'),
    path('file/save/', note_save, name='notes-file-save'),
    path('search/', note_search, name='notes-search'),
]
