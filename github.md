OK, so I have a few problems one I want to be able to automatically track  open issues and PRS on a certain Githib repo which is public and I can provide the link.

second I want to go to each all of these PRs that are open that are labeled "documentation" or created by me and find out the last comments and whether I need to respond and how long the last comment was that I’ve not responded to if I’m not the last person to comment.

Thirday, I want to check if one of them has been approved

fourthly I want to run all of these at certain times of day or different intervals maybe using celery

I want to see how I can do this using agents now my idea is (and I don’t know if I’m correct) I want you to talk to me about it is I need perhaps to have all of these as different agents and then to have one agent that controls which agent is going to do this so that on my app I can say I can set a tool call using the  Anthropic CLI and have this analysis sent back to me.

I am going to give you a very strict payload feedback that matches with my database that you need to respond to me in that manner an update if there’s any updates that need to be that of course mean me sending you initially they open my database records showing what I’ve saved so that you don’t duplicate back the information and you can copy and tell me if it’s very recent or not so one I don’t know if you are cloud code to calls using the anthropic CLI tokens can be able to do a call request on scrap those website and second I don’t know how to format these on this project so I want you to go through the cloud directory see how to structure this request, but I will first want you to go to plan mode and ask me questions so that overtime I can call a certain function on junk a specific time and I should be able to get that

from integrations.models import UserGitHubConfig, TrackedRepo
from github import Auth, Github

cfg = UserGitHubConfig.objects.get()
token = cfg.get_token()
username = cfg.github_username
print(f"username: '{username}'")
print(f"token starts with: {token[:8]}")

gh = Github(auth=Auth.Token(token))

# Test one search directly
results = list(gh.search_issues(f'is:pr is:open author:{username} repo:canonical/multipass'))
print(f"PRs by author: {len(results)}")

results = list(gh.search_issues(f"is:issue is:open assignee:{username} repo:canonical/multipass"))
print(f"Assigned issues: {len(results)}")
