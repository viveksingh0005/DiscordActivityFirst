import Avatar from "./Avatar";

const PlayerList = ({ members, myId }) => {
  if (!members || members.length === 0) {
    return <p className="text-sm text-haze">No one here yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {members.map((member) => (
        <li
          key={member.discordId}
          className="flex items-center gap-3 rounded-lg border border-line bg-panel px-3 py-2"
        >
          <Avatar
            discordId={member.discordId}
            avatar={member.avatar}
            name={member.username}
            className="h-9 w-9 text-sm"
          />
          <span className="min-w-0 flex-1 truncate font-medium text-paper">
            {member.username}
            {member.discordId === myId && <span className="text-haze"> (you)</span>}
          </span>
          {member.isHost && (
            <span className="shrink-0 rounded-full bg-[#FFB238] px-2 py-0.5 text-xs font-bold text-ink">
              Host
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

export default PlayerList;
